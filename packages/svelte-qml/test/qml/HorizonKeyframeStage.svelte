<script>
  import Stage from '../../../../apps/compositor/src/components/Stage.svelte'
  import { HL } from '../../../../apps/compositor/src/theme/tokens.js'
  import {
    cloneConfig,
    ensureTabGroupIds,
    findTabGroupForViewId,
    removeViewFromLayout,
    resolveFixtureMotion,
    splitNewPaneInLayout,
  } from '@turtle.tech/compositor'

  let { data, targetMs = 0 } = $props()
  const fixture = data.fixture
  const name = data.name ?? fixture.fixture
  const vw = fixture.viewport.w
  const vh = fixture.viewport.h
  const resolvedMotion = resolveFixtureMotion(
    fixture.motion ?? {
      preset: 'full',
      reflowMode: 'clip',
      easing: 'expo',
      springResponse: 0.3,
      springDamping: 1.0,
      tabEasing: 'snappy',
      tabDurMs: 170,
    },
  )
  const CURVE_BY_FIXTURE = {
    snappy: 'snappy',
    expo: 'outExpo',
    layout: 'outExpo',
    quint: 'easeOutQuint',
    inout: 'easeInOutCubic',
    back: 'softEaseOut',
  }
  const tabCurve = CURVE_BY_FIXTURE[resolvedMotion.tabEasing] ?? 'snappy'
  const motionOptions = {
    tabGeometryMs: resolvedMotion.tabDurMs,
    tabCurve,
    slideCurve: tabCurve,
  }

  let config = $state(cloneConfig(fixture.layout))
  let viewTitles = $state({ ...data.viewTitles })
  let viewIcons = $state({ ...data.viewIcons })

  let stageApi = null
  let started = false
  let done = $state(false)
  let splitSeq = 0

  // Virtual clock: Stage reads now/rAF/timers from here, so keyframes are deterministic.
  const FRAME_MS = 1000 / 60
  let clockNow = 0
  let nextId = 1
  const rafQ = new Map()
  const timers = new Map()

  function runDueTimers() {
    let ran = true
    let guard = 0
    while (ran && guard++ < 200) {
      ran = false
      const due = []
      for (const [id, t] of [...timers.entries()]) {
        if (t.at <= clockNow + 1e-6) {
          timers.delete(id)
          due.push(t.fn)
        }
      }
      for (const fn of due) {
        fn()
        ran = true
      }
    }
  }

  function advanceClock(dt) {
    clockNow += dt
    runDueTimers()
    const callbacks = [...rafQ.values()]
    rafQ.clear()
    for (const cb of callbacks) {
      try {
        cb(clockNow)
      } catch (err) {
        console.error('[keyframe raf]', err)
      }
    }
    runDueTimers()
  }

  const clock = {
    now: () => clockNow,
    requestAnimationFrame(cb) {
      const id = nextId++
      rafQ.set(id, cb)
      return id
    },
    cancelAnimationFrame(id) {
      rafQ.delete(id)
    },
    setTimeout(fn, ms) {
      const id = nextId++
      timers.set(id, { at: clockNow + Math.max(0, Number(ms) || 0), fn })
      return id
    },
    clearTimeout(id) {
      timers.delete(id)
    },
  }

  function findPane(node, id) {
    if (!node) return null
    if (Array.isArray(node.tabs)) return node.id === id ? node : null
    const views = node.views ?? []
    for (let i = 0; i < views.length; i++) {
      const hit = findPane(views[i], id)
      if (hit) return hit
    }
    return null
  }

  function applyAction(action) {
    if (!action) return
    if (action.type === 'switchTab') {
      const pane = findPane(config.root, action.paneId)
      if (!pane) return
      const viewId = pane.tabs[action.index]
      if (viewId && stageApi?.activateView) stageApi.activateView(viewId)
      return
    }
    if (action.type === 'splitRight') {
      const pane = findPane(config.root, action.paneId)
      if (!pane) return
      const activeId = pane.tabs[pane.activeTabIndex]
      if (!activeId) return
      const newId = `kf-${++splitSeq}`
      const run = () => {
        const res = splitNewPaneInLayout(config, activeId, 'right', newId, { maxDepth: 6 })
        if (!res.newViewId) return
        ensureTabGroupIds(res.config.root, config.root)
        const newPane = findTabGroupForViewId(res.config.root, newId)
        if (newPane) newPane.id = 'split-pane'
        viewTitles = { ...viewTitles, [newId]: `Pane ${splitSeq}` }
        viewIcons = { ...viewIcons, [newId]: 'file' }
        config = res.config
      }
      if (stageApi?.runAnimated) stageApi.runAnimated(run, 'pointer')
      else run()
      return
    }
    if (action.type === 'closeTab') {
      const run = () => {
        const next = removeViewFromLayout(config, action.viewId)
        if (!next.root) {
          config = { root: null }
          return
        }
        ensureTabGroupIds(next.root, config.root)
        config = next
      }
      if (stageApi?.runAnimated) stageApi.runAnimated(run, 'pointer')
      else run()
    }
  }

  function startTimeline() {
    if (started) return
    started = true
    // Let initial mount/overflow/pill timers settle at virtual t=0.
    setTimeout(() => {
      runDueTimers()
      setTimeout(() => {
        const actions = fixture.sequence ?? []
        if (targetMs > 0) {
          for (const ev of actions) {
            if (ev.atMs <= 0) applyAction(ev.action)
            else clock.setTimeout(() => applyAction(ev.action), ev.atMs)
          }
        }
        setTimeout(() => {
          let remaining = Math.max(0, targetMs)
          const step = () => {
            if (remaining <= 1e-6) {
              done = true
              return
            }
            const dt = Math.min(FRAME_MS, remaining)
            advanceClock(dt)
            remaining -= dt
            setTimeout(step, 0)
          }
          step()
        }, 25)
      }, 25)
    }, 60)
  }

  function onStageReady(api) {
    stageApi = api
    startTimeline()
  }
</script>

<!-- Minimal workspace-card host for one contract fixture (solid material, no app chrome).
     Keyframe goldens were captured against the contract's 28px LAYOUT_TOKENS.tabH. -->
<box objectName={`keyframe-root-${name}`} class="relative" width={vw} height={vh}>
  <box
    class={`absolute rounded-[16px] border border-[#5e5854]/45 bg-[${HL.layer1}] overflow-hidden`}
    x={0}
    y={0}
    width={vw}
    height={vh} />
  <box class="absolute flex flex-col" x={1} y={1} width={vw - 2} height={vh - 2}>
    <Stage
      bind:config
      {clock}
      motion={resolvedMotion.preset}
      {motionOptions}
      material={fixture.material?.mode ?? 'solid'}
      rim={fixture.material?.rim ?? 'hairline'}
      collapseInactiveTabs={false}
      tabBarHeight={28}
      viewTitles={viewTitles}
      viewIcons={viewIcons}
      onStageReady={onStageReady} />
  </box>
  <text objectName={`keyframe-status-${name}`} class="absolute opacity-0">{done ? 'done' : 'pending'}</text>
</box>
