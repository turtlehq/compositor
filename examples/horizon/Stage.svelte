<script>
  import {
    getRect,
    getSize,
    onMoved,
    onViewportResize,
    onWindowKeyDown,
    pointOf,
    releasePointerCapture,
    setPointerCapture
  } from '#platform'
  import { PRESS_ICON_MOTION } from '../../src/bits/mount-motion.js'
  import { onMotionChange, prefersReducedMotion } from '../../src/theme/motion.js'
  import {
    applySplitRatio,
    canSplitRect,
    collectTabViewIds,
    commitDropHover,
    computeClippedReflowBox,
    computeDropHover,
    computeLayoutRects,
    computeShakeOffset,
    computeTabFlipDeltas,
    contentRectForPane,
    easeOutExpo,
    easeTab,
    ensureTabGroupIds,
    equalizeSplitRatio,
    GHOST_CLEANUP_GRACE_MS,
    GHOST_LERP_SPEED,
    LAYOUT_DURATION_MS,
    lerpRect,
    nudgeSplitRatio,
    PANE_KEYBOARD_NUDGE_STEP,
    pointerToSplitRatio,
    resolveEffectiveMotion,
    RETIRE_DURATION_MS,
    SHAKE_DURATION_MS,
    shouldAnimateLayout,
    shouldAnimateTab,
    TAB_DURATION_MS,
    TAB_EXIT_DURATION_MS
  } from '../../src/vendor/horizon-core.js'
  import ViewCard from './ViewCard.svelte'
  import { HORIZON_METRICS } from './tokens.js'

  const DRAG_THRESHOLD_PX = 4

  let {
    config = $bindable(),
    viewValues = {},
    viewTitles = {},
    motion = 'full',
    onValueChange,
    onSplitPane,
    onAddTab,
    onCloseTab,
    onStageReady,
    gap = HORIZON_METRICS.gap,
    outerPadding = HORIZON_METRICS.outerPadding,
    panePadding = HORIZON_METRICS.panePadding,
    borderWidth = HORIZON_METRICS.borderWidth,
    tabBarHeight = HORIZON_METRICS.tabBarHeight,
    headerGap = HORIZON_METRICS.headerGap,
    minPaneW = HORIZON_METRICS.minPaneW,
    minPaneH = HORIZON_METRICS.minPaneH,
    resizerHitSize = HORIZON_METRICS.resizerHitSize,
    benchMode = false
  } = $props()

  let stageNode = null
  let stageSize = $state({ width: 1024, height: 620 })
  let activeResizerId = $state(null)
  let resizeState = null

  // Effective motion tier: user preference capped by system reduced-motion setting.
  let systemReduced = $state(prefersReducedMotion())
  const effectiveMotion = $derived(resolveEffectiveMotion(motion, systemReduced))

  // DOM/QML node registries for pure core drop-hover & FLIP measurement (ADR-0012).
  const tabBarNodes = new Map()
  const tabStripNodes = new Map()
  const tabNodes = new Map()

  let dragState = $state(null)
  let activeDragCapture = null

  // ── Motion state (all rAF & timeout handles tracked for clean teardown) ──
  let reflowRaf = 0
  let ghostRaf = 0
  let pillRaf = 0
  let flipRaf = 0
  let shakeRaf = 0
  const pendingTimers = new Set()

  let reflowPanes = $state(new Map()) // paneId -> ClippedReflowBox
  let reflowViews = $state(new Map()) // viewId -> ClippedReflowBox
  let retiringGhosts = $state([]) // [{ key, paneId, x, y, w, h, title, exiting }]
  let tabExitClones = $state([]) // [{ key, tabId, x, y, w, h, title, wasActive, exiting }]
  let ghostPos = $state(null) // Rect | null
  let ghostLastTs = 0
  let shakeState = $state(null) // { paneId, dx } | null

  // Active tab pill rects in tabbar-local coords: paneId -> Rect
  let pillRects = $state(new Map())
  // Sibling tab FLIP horizontal offsets (px): "paneId:tabId" -> number
  let tabFlipDx = $state(new Map())
  // Newly added tabs starting from scale-90 -translate-x-1.5 opacity-0
  let enteringTabs = $state(new Set())

  let cloneSeq = 0
  let pendingBefore = null // snapshot captured right before a mutation
  let suppressPillGlide = false

  function scheduleTimer(fn, ms) {
    const id = setTimeout(() => {
      pendingTimers.delete(id)
      fn()
    }, ms)
    pendingTimers.add(id)
    return id
  }

  function stopAllAnimations() {
    if (reflowRaf) { cancelAnimationFrame(reflowRaf); reflowRaf = 0 }
    if (ghostRaf) { cancelAnimationFrame(ghostRaf); ghostRaf = 0 }
    if (pillRaf) { cancelAnimationFrame(pillRaf); pillRaf = 0 }
    if (flipRaf) { cancelAnimationFrame(flipRaf); flipRaf = 0 }
    if (shakeRaf) { cancelAnimationFrame(shakeRaf); shakeRaf = 0 }
    for (const id of [...pendingTimers]) clearTimeout(id)
    pendingTimers.clear()
    reflowPanes = new Map()
    reflowViews = new Map()
    retiringGhosts = []
    tabExitClones = []
    tabFlipDx = new Map()
    enteringTabs = new Set()
    shakeState = null
  }

  $effect(() => {
    const off = onMotionChange(() => {
      systemReduced = prefersReducedMotion()
    })
    return () => {
      off?.()
      stopAllAnimations()
    }
  })

  // Immediately clear live animations when effectiveMotion drops below 'full'.
  $effect(() => {
    if (effectiveMotion !== 'full') {
      stopAllAnimations()
      if (dragState?.active && dragState.hover?.ghostRect) {
        ghostPos = { ...dragState.hover.ghostRect }
      }
      snapAllActivePills()
    }
  })

  function measureStage() {
    if (!stageNode) return
    const sz = getSize(stageNode)
    if (sz.width > 0 && sz.height > 0) {
      if (sz.width !== stageSize.width || sz.height !== stageSize.height) {
        stageSize = { width: sz.width, height: sz.height }
        suppressPillGlide = true
      }
    }
  }

  function attachStage(node) {
    stageNode = node
    measureStage()
    const offMoved = onMoved(node, measureStage)
    const offVp = onViewportResize(measureStage)
    const offKey = onWindowKeyDown((ev) => {
      if (ev.key === 'Escape' && dragState) {
        ev.preventDefault?.()
        cancelTabDrag()
      }
    })
    return () => {
      if (stageNode === node) stageNode = null
      offMoved?.()
      offVp?.()
      offKey?.()
      stopAllAnimations()
    }
  }

  function attachTabBar(paneId) {
    return (node) => {
      tabBarNodes.set(paneId, node)
      return () => {
        if (tabBarNodes.get(paneId) === node) tabBarNodes.delete(paneId)
      }
    }
  }

  function attachTabStrip(paneId) {
    return (node) => {
      tabStripNodes.set(paneId, node)
      return () => {
        if (tabStripNodes.get(paneId) === node) tabStripNodes.delete(paneId)
      }
    }
  }

  function attachTabEl(paneId, tabId) {
    const key = paneId + ':' + tabId
    return (node) => {
      tabNodes.set(key, node)
      return () => {
        if (tabNodes.get(key) === node) tabNodes.delete(key)
      }
    }
  }

  const solved = $derived.by(() => {
    if (config?.root) ensureTabGroupIds(config.root)
    return computeLayoutRects(config?.root, stageSize, {
      gap,
      outerPadding,
      minPaneW,
      minPaneH,
      resizerHitSize
    })
  })

  // Flat keyed view ownership for Layer 2 (views stay mounted across tab switches, splits, moves, drags).
  const viewOwnership = $derived.by(() => {
    const ids = config?.root ? collectTabViewIds(config) : []
    const ownerMap = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      for (let t = 0; t < pane.config.tabs.length; t++) {
        const vid = pane.config.tabs[t]
        ownerMap.set(vid, {
          pane,
          tabIndex: t,
          isActive: t === pane.config.activeTabIndex
        })
      }
    }
    return { ids, ownerMap, totalTabs: ids.length }
  })

  function bumpConfig() {
    config = { ...config }
  }

  function viewTitle(id) {
    return viewTitles[id] ?? id
  }

  function contentRect(pane) {
    return contentRectForPane(pane, {
      panePadding,
      borderWidth,
      tabBarHeight,
      headerGap
    })
  }

  // ── Snapshot / measurement helpers ──
  function measureTabLefts() {
    const byPane = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const stripNode = tabStripNodes.get(pane.id)
      if (!stripNode) continue
      const sr = getRect(stripNode)
      const lefts = new Map()
      for (let t = 0; t < pane.config.tabs.length; t++) {
        const tid = pane.config.tabs[t]
        const tn = tabNodes.get(pane.id + ':' + tid)
        if (!tn) continue
        const tr = getRect(tn)
        lefts.set(tid, tr.x - sr.x)
      }
      byPane.set(pane.id, lefts)
    }
    return byPane
  }

  function measureAllTabRectsInStage() {
    const out = new Map()
    if (!stageNode) return out
    const stageRect = getRect(stageNode)
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      for (let t = 0; t < pane.config.tabs.length; t++) {
        const tid = pane.config.tabs[t]
        const tn = tabNodes.get(pane.id + ':' + tid)
        if (!tn) continue
        const tr = getRect(tn)
        out.set(tid, {
          paneId: pane.id,
          wasActive: t === pane.config.activeTabIndex,
          x: tr.x - stageRect.x,
          y: tr.y - stageRect.y,
          w: tr.width,
          h: tr.height,
          title: viewTitle(tid)
        })
      }
    }
    return out
  }

  function measureActiveTabLocalRect(pane) {
    const activeId = pane.config.tabs[pane.config.activeTabIndex]
    if (!activeId) return null
    const barNode = tabBarNodes.get(pane.id)
    const tn = tabNodes.get(pane.id + ':' + activeId)
    if (!barNode || !tn) return null
    const br = getRect(barNode)
    const tr = getRect(tn)
    if (tr.width <= 0 || tr.height <= 0) return null
    return {
      x: tr.x - br.x,
      y: tr.y - br.y,
      w: tr.width,
      h: tr.height
    }
  }

  function snapshotState(cause) {
    const panes = new Map()
    const paneTitles = new Map()
    const views = new Map()
    const allTabs = new Set()
    for (let i = 0; i < solved.paneList.length; i++) {
      const p = solved.paneList[i]
      panes.set(p.id, { x: p.x, y: p.y, w: p.w, h: p.h })
      const activeId = p.config.tabs[p.config.activeTabIndex]
      paneTitles.set(p.id, activeId ? viewTitle(activeId) : p.id)
      if (activeId) views.set(activeId, contentRect(p))
      for (let t = 0; t < p.config.tabs.length; t++) allTabs.add(p.config.tabs[t])
    }
    const activeKeys = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const p = solved.paneList[i]
      activeKeys.set(p.id, p.config.tabs[p.config.activeTabIndex] ?? null)
    }
    return {
      cause,
      panes,
      paneTitles,
      views,
      allTabs,
      tabLefts: measureTabLefts(),
      tabRectsInStage: measureAllTabRectsInStage(),
      activeKeys
    }
  }

  function captureBefore(cause = 'pointer') {
    pendingBefore = snapshotState(cause)
  }

  // Expose mutation hook so App.svelte toolbar buttons trigger reflow & ghosts cleanly.
  $effect(() => {
    onStageReady?.({
      captureBefore,
      triggerShake: (paneId) => triggerPaneShake(paneId),
      runAnimated: (fn, cause = 'pointer') => {
        captureBefore(cause)
        fn?.()
      }
    })
  })

  // ── Reflow animation (Translate + Clip outer wrapper, final size inner) ──
  function startReflowAnimation(before, cause) {
    if (reflowRaf) { cancelAnimationFrame(reflowRaf); reflowRaf = 0 }
    if (!shouldAnimateLayout(effectiveMotion, cause)) {
      reflowPanes = new Map()
      reflowViews = new Map()
      return
    }
    const startedAt = Date.now()
    const step = () => {
      const raw = Math.min(1, (Date.now() - startedAt) / LAYOUT_DURATION_MS)
      const p = easeOutExpo(raw)
      const nextPanes = new Map()
      const nextViews = new Map()

      for (let i = 0; i < solved.paneList.length; i++) {
        const pane = solved.paneList[i]
        const from = before.panes.get(pane.id)
        if (!from) continue
        const box = computeClippedReflowBox(from, pane, p)
        if (box.active) nextPanes.set(pane.id, box)

        const activeId = pane.config.tabs[pane.config.activeTabIndex]
        if (!activeId) continue
        const vFrom = before.views.get(activeId)
        if (!vFrom) continue
        const vBox = computeClippedReflowBox(vFrom, contentRect(pane), p)
        if (vBox.active) nextViews.set(activeId, vBox)
      }

      if (raw >= 1 || (nextPanes.size === 0 && nextViews.size === 0)) {
        reflowPanes = new Map()
        reflowViews = new Map()
        reflowRaf = 0
        return
      }
      reflowPanes = nextPanes
      reflowViews = nextViews
      reflowRaf = requestAnimationFrame(step)
    }
    reflowRaf = requestAnimationFrame(step)
  }

  // ── Retiring pane fade-out ghosts (Layer 0 behind live panes) ──
  function spawnRetiringGhosts(beforePanes, beforeTitles, nextPaneList, cause) {
    if (!shouldAnimateLayout(effectiveMotion, cause)) return
    const nextIds = new Set()
    for (let i = 0; i < nextPaneList.length; i++) nextIds.add(nextPaneList[i].id)
    const spawned = []
    beforePanes.forEach((rect, paneId) => {
      if (nextIds.has(paneId)) return
      spawned.push({
        key: `${paneId}-${++cloneSeq}`,
        paneId,
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        title: beforeTitles.get(paneId) ?? paneId,
        exiting: false
      })
    })
    if (spawned.length === 0) return
    retiringGhosts = [...retiringGhosts, ...spawned]
    const keys = new Set(spawned.map((g) => g.key))
    scheduleTimer(() => {
      retiringGhosts = retiringGhosts.map((g) => (keys.has(g.key) ? { ...g, exiting: true } : g))
    }, 16)
    scheduleTimer(() => {
      retiringGhosts = retiringGhosts.filter((g) => !keys.has(g.key))
    }, RETIRE_DURATION_MS + GHOST_CLEANUP_GRACE_MS)
  }

  // ── Closing tab exit clones (Layer 4) ──
  function spawnTabExitClones(before, nextAllTabs, cause) {
    if (cause !== 'pointer' || !shouldAnimateTab(effectiveMotion)) return
    const spawned = []
    before.tabRectsInStage.forEach((info, tabId) => {
      if (nextAllTabs.has(tabId)) return
      if (info.w <= 0 || info.h <= 0) return
      spawned.push({
        key: `${tabId}-${++cloneSeq}`,
        tabId,
        x: info.x,
        y: info.y,
        w: info.w,
        h: info.h,
        title: info.title,
        wasActive: info.wasActive,
        exiting: false
      })
    })
    if (spawned.length === 0) return
    tabExitClones = [...tabExitClones, ...spawned]
    const keys = new Set(spawned.map((c) => c.key))
    scheduleTimer(() => {
      tabExitClones = tabExitClones.map((c) => (keys.has(c.key) ? { ...c, exiting: true } : c))
    }, 16)
    scheduleTimer(() => {
      tabExitClones = tabExitClones.filter((c) => !keys.has(c.key))
    }, TAB_EXIT_DURATION_MS + GHOST_CLEANUP_GRACE_MS)
  }

  // ── Entering tab animation ──
  function markEnteringTabs(beforeAllTabs, nextAllTabs, cause) {
    if (cause !== 'pointer' || !shouldAnimateTab(effectiveMotion)) return
    const added = []
    nextAllTabs.forEach((tid) => {
      if (!beforeAllTabs.has(tid)) added.push(tid)
    })
    if (added.length === 0) return
    const next = new Set(enteringTabs)
    for (let i = 0; i < added.length; i++) next.add(added[i])
    enteringTabs = next
    scheduleTimer(() => {
      const cleared = new Set(enteringTabs)
      for (let i = 0; i < added.length; i++) cleared.delete(added[i])
      enteringTabs = cleared
    }, 24)
  }

  // ── Sibling tab FLIP animation (computeTabFlipDeltas over 170ms easeTab) ──
  function startTabFlipAnimation(beforeTabLefts, cause) {
    if (flipRaf) { cancelAnimationFrame(flipRaf); flipRaf = 0 }
    if (cause !== 'pointer' || !shouldAnimateTab(effectiveMotion)) {
      tabFlipDx = new Map()
      return
    }
    const nextTabLefts = measureTabLefts()
    const startDeltas = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const prevL = beforeTabLefts.get(pane.id)
      const nextL = nextTabLefts.get(pane.id)
      if (!prevL || !nextL) continue
      const deltas = computeTabFlipDeltas(prevL, nextL)
      deltas.forEach((dx, tid) => {
        startDeltas.set(pane.id + ':' + tid, dx)
      })
    }
    if (startDeltas.size === 0) {
      tabFlipDx = new Map()
      return
    }
    const startedAt = Date.now()
    const step = () => {
      const raw = Math.min(1, (Date.now() - startedAt) / TAB_DURATION_MS)
      const rem = 1 - easeTab(raw)
      if (raw >= 1 || rem <= 0.005) {
        tabFlipDx = new Map()
        flipRaf = 0
        return
      }
      const next = new Map()
      startDeltas.forEach((dx, key) => {
        const cur = Math.round(dx * rem)
        if (cur !== 0) next.set(key, cur)
      })
      tabFlipDx = next
      flipRaf = requestAnimationFrame(step)
    }
    step()
  }

  // ── Sliding active-tab pill ──
  function snapAllActivePills() {
    const next = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const rect = measureActiveTabLocalRect(pane)
      if (rect) next.set(pane.id, rect)
    }
    pillRects = next
  }

  function animateActivePills(cause) {
    if (pillRaf) { cancelAnimationFrame(pillRaf); pillRaf = 0 }
    const targets = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const rect = measureActiveTabLocalRect(pane)
      if (rect) targets.set(pane.id, rect)
    }
    if (
      suppressPillGlide ||
      cause !== 'pointer' ||
      !shouldAnimateTab(effectiveMotion) ||
      pillRects.size === 0
    ) {
      suppressPillGlide = false
      pillRects = targets
      return
    }
    const starts = new Map()
    let anyMove = false
    targets.forEach((t, paneId) => {
      const prev = pillRects.get(paneId)
      if (!prev) {
        starts.set(paneId, t)
        return
      }
      if (
        Math.abs(prev.x - t.x) > 0.5 ||
        Math.abs(prev.w - t.w) > 0.5 ||
        Math.abs(prev.y - t.y) > 0.5 ||
        Math.abs(prev.h - t.h) > 0.5
      ) {
        anyMove = true
      }
      starts.set(paneId, prev)
    })
    if (!anyMove) {
      pillRects = targets
      return
    }
    const startedAt = Date.now()
    const step = () => {
      const raw = Math.min(1, (Date.now() - startedAt) / TAB_DURATION_MS)
      const p = easeTab(raw)
      if (raw >= 1) {
        pillRects = targets
        pillRaf = 0
        return
      }
      const next = new Map()
      targets.forEach((t, paneId) => {
        const s = starts.get(paneId) ?? t
        next.set(paneId, {
          x: s.x + (t.x - s.x) * p,
          y: s.y + (t.y - s.y) * p,
          w: s.w + (t.w - s.w) * p,
          h: s.h + (t.h - s.h) * p
        })
      })
      pillRects = next
      pillRaf = requestAnimationFrame(step)
    }
    pillRaf = requestAnimationFrame(step)
  }

  // ── Blocked min-size split red-border shake (340ms) ──
  function triggerPaneShake(paneId) {
    if (shakeRaf) { cancelAnimationFrame(shakeRaf); shakeRaf = 0 }
    if (effectiveMotion !== 'full') {
      // Non-full motion: brief red border flash with zero displacement.
      shakeState = { paneId, dx: 0 }
      scheduleTimer(() => {
        if (shakeState?.paneId === paneId) shakeState = null
      }, SHAKE_DURATION_MS)
      return
    }
    const startedAt = Date.now()
    const step = () => {
      const raw = Math.min(1, (Date.now() - startedAt) / SHAKE_DURATION_MS)
      if (raw >= 1) {
        shakeState = null
        shakeRaf = 0
        return
      }
      shakeState = { paneId, dx: computeShakeOffset(raw, 5) }
      shakeRaf = requestAnimationFrame(step)
    }
    shakeRaf = requestAnimationFrame(step)
  }

  // ── Gliding drop ghost via pure core lerpRect ──
  function stepGhost() {
    const target = dragState?.active ? dragState.hover?.ghostRect : null
    if (!target) {
      ghostPos = null
      ghostRaf = 0
      return
    }
    const now = Date.now()
    if (!ghostPos || effectiveMotion !== 'full') {
      ghostPos = { ...target }
      ghostLastTs = now
      ghostRaf = 0
      return
    }
    const dtSec = (now - ghostLastTs) / 1000
    ghostLastTs = now
    const res = lerpRect(ghostPos, target, dtSec, GHOST_LERP_SPEED, 0.5)
    ghostPos = res.rect
    ghostRaf = res.settled ? 0 : requestAnimationFrame(stepGhost)
  }

  function updateGhostTarget(target) {
    if (!target) {
      ghostPos = null
      if (ghostRaf) { cancelAnimationFrame(ghostRaf); ghostRaf = 0 }
      return
    }
    if (!ghostPos || effectiveMotion !== 'full') {
      ghostPos = { ...target }
      ghostLastTs = Date.now()
      return
    }
    if (!ghostRaf) {
      ghostLastTs = Date.now()
      ghostRaf = requestAnimationFrame(stepGhost)
    }
  }

  // Consume pending snapshots after layout/tab state updates & measure pills on mount.
  $effect(() => {
    // Track solved pane list, tab lists, active indices, and stage size.
    const _sig = solved.paneList
      .map((p) => `${p.id}:${Math.round(p.x)}:${Math.round(p.y)}:${Math.round(p.w)}:${Math.round(p.h)}:${p.config.activeTabIndex}:${p.config.tabs.join(',')}`)
      .join('|')
    const _sz = `${stageSize.width}x${stageSize.height}`
    void _sig
    void _sz

    const before = pendingBefore
    pendingBefore = null

    if (before) {
      const nextAllTabs = new Set(viewOwnership.ids)
      const layoutChanged =
        before.panes.size !== solved.paneList.length ||
        solved.paneList.some((p) => {
          const prev = before.panes.get(p.id)
          return (
            !prev ||
            Math.abs(prev.x - p.x) > 0.5 ||
            Math.abs(prev.y - p.y) > 0.5 ||
            Math.abs(prev.w - p.w) > 0.5 ||
            Math.abs(prev.h - p.h) > 0.5
          )
        })
      const tabsChanged =
        before.allTabs.size !== nextAllTabs.size ||
        solved.paneList.some((p) => {
          const prevL = before.tabLefts.get(p.id)
          return !prevL || prevL.size !== p.config.tabs.length
        })

      if (layoutChanged) {
        startReflowAnimation(before, before.cause)
        spawnRetiringGhosts(before.panes, before.paneTitles, solved.paneList, before.cause)
      }
      if (tabsChanged || before.allTabs.size !== nextAllTabs.size) {
        spawnTabExitClones(before, nextAllTabs, before.cause)
        markEnteringTabs(before.allTabs, nextAllTabs, before.cause)
      }
      scheduleTimer(() => {
        if (tabsChanged) startTabFlipAnimation(before.tabLefts, before.cause)
        animateActivePills(before.cause)
      }, 0)
    } else if (!resizeState) {
      scheduleTimer(() => {
        if (!resizeState && pillRects.size === 0) snapAllActivePills()
      }, 0)
    }
  })

  // QV4-safe benchmark trigger for `examples/horizon/main.qml --bench`.
  let benchStep = 0
  let benchMoved = $state(0)
  let benchMinR = $state(99)
  let benchMaxR = $state(-1)

  function runBenchStep() {
    const rz = solved.resizers[0]
    if (!rz) return
    const baseX = rz.splitRect.x + rz.splitRect.w * 0.3
    const dx = Math.sin((benchStep / 120) * Math.PI * 4) * 140
    benchStep += 1
    const nextRatio = pointerToSplitRatio(rz, baseX + dx, gap)
    const res = applySplitRatio(rz.split, rz.index, nextRatio, {
      min: rz.minRatio,
      max: rz.maxRatio
    })
    if (res.changed) bumpConfig()
    benchMoved += 1
    if (res.ratio < benchMinR) benchMinR = res.ratio
    if (res.ratio > benchMaxR) benchMaxR = res.ratio
  }

  // ── Tabs: activation, add, close, split & keyboard ──
  function activateTab(paneConfig, idx, cause = 'pointer') {
    if (paneConfig.activeTabIndex === idx) return
    captureBefore(cause)
    paneConfig.activeTabIndex = idx
    bumpConfig()
  }

  function handleAddTabClick(paneConfig) {
    captureBefore('pointer')
    onAddTab?.(paneConfig)
  }

  function handleCloseTabClick(tabId, cause = 'pointer') {
    captureBefore(cause)
    onCloseTab?.(tabId)
  }

  function handleSplitFromView(viewId, direction) {
    const owner = viewOwnership.ownerMap.get(viewId)
    if (owner) {
      const side = direction === 'right' ? 'right' : direction === 'left' ? 'left' : direction === 'up' ? 'top' : 'bottom'
      if (!canSplitRect(owner.pane, side, { gap, outerPadding, minPaneW, minPaneH })) {
        triggerPaneShake(owner.pane.id)
        return
      }
    }
    captureBefore('pointer')
    const ok = onSplitPane?.(viewId, direction)
    if (ok === false && owner) {
      pendingBefore = null
      triggerPaneShake(owner.pane.id)
    }
  }

  function onTabKeyDown(ev, pane, idx, tabId) {
    const len = pane.config.tabs.length
    if (ev.key === 'ArrowRight' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane.config, (idx + 1) % len, 'keyboard')
      return
    }
    if (ev.key === 'ArrowLeft' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane.config, (idx - 1 + len) % len, 'keyboard')
      return
    }
    if (ev.key === 'Home' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane.config, 0, 'keyboard')
      return
    }
    if (ev.key === 'End' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane.config, len - 1, 'keyboard')
      return
    }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && viewOwnership.totalTabs > 1) {
      ev.preventDefault?.()
      handleCloseTabClick(tabId, 'keyboard')
    }
  }

  // ── Tabs: pointer drag via pure core computeDropHover + commitDropHover ──
  function measureTabStripInStage(pane) {
    if (!stageNode) return null
    const stripNode = tabStripNodes.get(pane.id)
    if (!stripNode) return null
    const stageRect = getRect(stageNode)
    const sr = getRect(stripNode)
    const tabRects = []
    for (let i = 0; i < pane.config.tabs.length; i++) {
      const tid = pane.config.tabs[i]
      const tn = tabNodes.get(pane.id + ':' + tid)
      if (!tn) continue
      const tr = getRect(tn)
      tabRects.push({
        x: tr.x - stageRect.x,
        y: tr.y - stageRect.y,
        w: tr.width,
        h: tr.height
      })
    }
    return {
      stripRect: {
        x: sr.x - stageRect.x,
        y: sr.y - stageRect.y,
        w: sr.width,
        h: sr.height
      },
      tabRects
    }
  }

  function cancelTabDrag() {
    if (activeDragCapture) {
      releasePointerCapture(activeDragCapture.node, activeDragCapture.pointerId)
      activeDragCapture = null
    }
    dragState = null
    updateGhostTarget(null)
  }

  function onTabPointerDown(ev, pane, tabId) {
    if (pane.config.locked || !stageNode) return
    const target = ev.currentTarget
    const pt = pointOf(ev)
    const tabRect = getRect(target)
    const stageRect = getRect(stageNode)
    activateTab(pane.config, pane.config.tabs.indexOf(tabId), 'pointer')
    activeDragCapture = { node: target, pointerId: ev.pointerId }
    setPointerCapture(target, ev.pointerId)
    dragState = {
      sourcePaneId: pane.id,
      sourceGroup: pane.config,
      tabIds: [tabId],
      activeTabId: tabId,
      startX: pt.x,
      startY: pt.y,
      px: pt.x - stageRect.x,
      py: pt.y - stageRect.y,
      grabOffsetX: pt.x - tabRect.x,
      grabOffsetY: pt.y - tabRect.y,
      active: false,
      hover: null
    }
  }

  function onTabPointerMove(ev) {
    if (!dragState || !stageNode) return
    const pt = pointOf(ev)
    const dx = pt.x - dragState.startX
    const dy = pt.y - dragState.startY
    let active = dragState.active
    if (!active) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
      active = true
    }
    const stageRect = getRect(stageNode)
    const px = pt.x - stageRect.x
    const py = pt.y - stageRect.y
    const hover = computeDropHover({
      panes: solved.paneList,
      point: { x: px, y: py },
      sourceTabGroup: dragState.sourceGroup,
      dragMode: 'tab',
      dragTabCount: dragState.tabIds.length,
      panePadding,
      borderWidth,
      tabBarHeight,
      gap,
      minPaneW,
      minPaneH,
      canDropSide: () => true,
      measureTabStrip: measureTabStripInStage
    })
    dragState = {
      ...dragState,
      active,
      px,
      py,
      hover
    }
    updateGhostTarget(hover ? hover.ghostRect : null)
  }

  function onTabPointerUp() {
    if (!dragState) return
    const current = dragState
    cancelTabDrag()
    if (!current.active || !current.hover || !config?.root) return
    if (current.hover.blocked) {
      triggerPaneShake(current.hover.pane.id)
      return
    }
    captureBefore('pointer')
    const res = commitDropHover({
      config,
      source: current.sourceGroup,
      hover: current.hover,
      tabIds: current.tabIds,
      activeTabId: current.activeTabId
    })
    if (res.committed) bumpConfig()
    else pendingBefore = null
  }

  // ── Resizers: pure core pointer / equalize / keyboard nudge ──
  function onResizerPointerDown(ev, rz) {
    activeResizerId = rz.id
    const target = ev.currentTarget
    resizeState = { rz, target, pointerId: ev.pointerId }
    setPointerCapture(target, ev.pointerId)
  }

  function onResizerPointerMove(ev, rz) {
    if (!resizeState || resizeState.rz.id !== rz.id || !stageNode) return
    const stageRect = getRect(stageNode)
    const pt = pointOf(ev)
    const isHoriz = rz.direction === 'horizontal'
    const posInStage = isHoriz ? pt.x - stageRect.x : pt.y - stageRect.y
    const nextRatio = pointerToSplitRatio(rz, posInStage, gap)
    const res = applySplitRatio(rz.split, rz.index, nextRatio, {
      min: rz.minRatio,
      max: rz.maxRatio
    })
    if (res.changed) {
      suppressPillGlide = true
      bumpConfig()
    }
  }

  function onResizerPointerUp(ev) {
    if (!resizeState) return
    const { target, pointerId } = resizeState
    resizeState = null
    activeResizerId = null
    releasePointerCapture(target, pointerId)
    snapAllActivePills()
  }

  function onResizerDoubleClick(rz) {
    const nextRatio = equalizeSplitRatio(rz)
    const res = applySplitRatio(rz.split, rz.index, nextRatio, {
      min: rz.minRatio,
      max: rz.maxRatio
    })
    if (res.changed) {
      captureBefore('pointer')
      bumpConfig()
    }
  }

  function onResizerKeyDown(ev, rz) {
    const dec = rz.direction === 'horizontal' ? 'ArrowLeft' : 'ArrowUp'
    const inc = rz.direction === 'horizontal' ? 'ArrowRight' : 'ArrowDown'
    if (ev.key !== dec && ev.key !== inc) return
    ev.preventDefault?.()
    const delta = ev.key === dec ? -PANE_KEYBOARD_NUDGE_STEP : PANE_KEYBOARD_NUDGE_STEP
    const nextRatio = nudgeSplitRatio(rz, delta)
    const res = applySplitRatio(rz.split, rz.index, nextRatio, {
      min: rz.minRatio,
      max: rz.maxRatio
    })
    if (res.changed) {
      suppressPillGlide = true
      bumpConfig()
    }
  }
</script>

<box
  {@attach attachStage}
  objectName="horizon-stage"
  class="relative flex-1 min-h-0 min-w-0 w-full bg-background overflow-hidden">
  <!-- Layer 0: Retiring pane fade-out ghosts (chrome-only, behind live panes) -->
  {#each retiringGhosts as g (g.key)}
    <box
      objectName={`retiring-ghost-${g.paneId}`}
      x={g.x}
      y={g.y}
      width={g.w}
      height={g.h}
      class={`absolute pointer-events-none rounded-md border border-border bg-card overflow-hidden transition duration-150 ease-out ${g.exiting ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}`}>
      <box class="px-2 py-2 border-b border-border/50">
        <text class="text-xs text-muted-foreground">{g.title}</text>
      </box>
    </box>
  {/each}

  <!-- Layer 1: Flat keyed panes (Translate + Clip outer wrapper, final-size inner card) -->
  {#each solved.paneList as pane (pane.id)}
    {@const pClip = reflowPanes.get(pane.id)}
    {@const isShaking = shakeState && shakeState.paneId === pane.id}
    {@const shakeDx = isShaking ? shakeState.dx : 0}
    {@const px = (pClip ? pClip.x : pane.x) + shakeDx}
    {@const py = pClip ? pClip.y : pane.y}
    {@const pw = pClip ? pClip.w : pane.w}
    {@const ph = pClip ? pClip.h : pane.h}
    {@const pill = pillRects.get(pane.id)}
    {@const activeTabId = pane.config.tabs[pane.config.activeTabIndex]}
    {@const activeIsDragging = Boolean(dragState && dragState.active && activeTabId && dragState.tabIds.indexOf(activeTabId) !== -1)}
    <box
      objectName={`pane-${pane.id}`}
      class="absolute overflow-hidden"
      x={px}
      y={py}
      width={pw}
      height={ph}>
      <box
        class={`absolute rounded-md border bg-card overflow-hidden ${isShaking ? 'border-destructive' : 'border-border'}`}
        x={0}
        y={0}
        width={pane.w}
        height={pane.h}>
        <box
          {@attach attachTabBar(pane.id)}
          objectName={`tabbar-${pane.id}`}
          x={borderWidth + panePadding}
          y={borderWidth + panePadding}
          width={Math.max(0, pane.w - (borderWidth + panePadding) * 2)}
          height={tabBarHeight}
          class="absolute flex flex-row items-center gap-1 min-w-0">
          {#if pill}
            <box
              objectName={`active-pill-${pane.id}`}
              x={pill.x}
              y={pill.y}
              width={pill.w}
              height={pill.h}
              class={`absolute pointer-events-none rounded border border-input bg-accent transition-opacity duration-100 ${activeIsDragging ? 'opacity-40' : 'opacity-100'}`} />
          {/if}
          <box
            {@attach attachTabStrip(pane.id)}
            objectName={`tabs-${pane.id}`}
            role="tablist"
            class="flex flex-row items-center gap-1 min-w-0 overflow-hidden">
            {#each pane.config.tabs as tabId, idx (tabId)}
              {@const isActive = idx === pane.config.activeTabIndex}
              {@const isDraggingThis = Boolean(dragState && dragState.active && dragState.tabIds.indexOf(tabId) !== -1)}
              {@const isEntering = enteringTabs.has(tabId)}
              {@const flipDx = tabFlipDx.get(pane.id + ':' + tabId) ?? 0}
              <box
                {@attach attachTabEl(pane.id, tabId)}
                objectName={`tab-${tabId}`}
                role="tab"
                aria-selected={isActive}
                tabindex={isActive ? 0 : -1}
                class={`flex flex-row items-center gap-1 h-7 px-2 rounded border shrink-0 cursor-pointer ${flipDx !== 0 ? `translate-x-[${flipDx}px]` : 'transition duration-150 ease-out'} ${isActive && !pill ? 'bg-accent border-input' : isActive ? 'bg-transparent border-transparent' : 'bg-transparent border-transparent hover:bg-muted'}${isDraggingThis ? ' opacity-40' : isEntering ? ' opacity-0 scale-90 -translate-x-1.5' : ' opacity-100 scale-100'}`}
                onpointerdown={(ev) => onTabPointerDown(ev, pane, tabId)}
                onpointermove={onTabPointerMove}
                onpointerup={onTabPointerUp}
                onpointercancel={cancelTabDrag}
                onkeydown={(ev) => onTabKeyDown(ev, pane, idx, tabId)}>
                <text
                  objectName={`tab-label-${tabId}`}
                  class={`text-xs ${isActive ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>{viewTitle(tabId)}</text>
                {#if viewOwnership.totalTabs > 1}
                  <button
                    objectName={`tab-close-${tabId}`}
                    class={`flex items-center justify-center w-4 h-4 rounded hover:bg-border ${PRESS_ICON_MOTION}`}
                    onpointerdown={(ev) => ev.stopPropagation?.()}
                    onclick={(ev) => {
                      ev.stopPropagation?.()
                      handleCloseTabClick(tabId, 'pointer')
                    }}>
                    <text class="text-[11px] text-muted-foreground">×</text>
                  </button>
                {/if}
              </box>
            {/each}
          </box>
          <button
            objectName={`tab-add-${pane.id}`}
            class={`flex items-center justify-center w-7 h-7 rounded border border-transparent hover:bg-muted hover:border-border shrink-0 ${PRESS_ICON_MOTION}`}
            onclick={() => handleAddTabClick(pane.config)}>
            <text class="text-xs text-muted-foreground">+</text>
          </button>
        </box>
      </box>
    </box>
  {/each}

  <!-- Layer 2: Flat keyed view hosts (Translate + Clip outer wrapper, final-size inner card) -->
  {#each viewOwnership.ids as viewId (viewId)}
    {@const owner = viewOwnership.ownerMap.get(viewId)}
    {@const rect = owner ? contentRect(owner.pane) : { x: 0, y: 0, w: 0, h: 0 }}
    {@const vClip = owner && owner.isActive ? reflowViews.get(viewId) : null}
    {@const isShaking = owner && shakeState && shakeState.paneId === owner.pane.id}
    {@const shakeDx = isShaking ? shakeState.dx : 0}
    <box
      objectName={`view-${viewId}`}
      x={(vClip ? vClip.x : rect.x) + shakeDx}
      y={vClip ? vClip.y : rect.y}
      width={vClip ? vClip.w : rect.w}
      height={vClip ? vClip.h : rect.h}
      class={`absolute overflow-hidden${!owner || !owner.isActive ? ' hidden' : ''}`}>
      <box
        class="absolute"
        x={0}
        y={0}
        width={rect.w}
        height={rect.h}>
        <ViewCard
          {viewId}
          title={viewTitle(viewId)}
          value={viewValues[viewId] ?? ''}
          onValueChange={(v) => onValueChange?.(viewId, v)}
          onSplitH={() => handleSplitFromView(viewId, 'right')}
          onSplitV={() => handleSplitFromView(viewId, 'down')} />
      </box>
    </box>
  {/each}

  <!-- Layer 3: Flat keyed resizers -->
  {#each solved.resizers as rz (rz.id)}
    {@const isActive = activeResizerId === rz.id}
    {@const isHoriz = rz.direction === 'horizontal'}
    <box
      objectName={`resizer-${rz.id}`}
      role="separator"
      tabindex={0}
      aria-orientation={rz.direction}
      aria-label={`Resize split ${rz.id}`}
      aria-valuemin={Math.round(rz.minRatio * 100)}
      aria-valuemax={Math.round(rz.maxRatio * 100)}
      aria-valuenow={Math.round(rz.ratio * 100)}
      x={rz.x}
      y={rz.y}
      width={rz.w}
      height={rz.h}
      class={`absolute flex items-center justify-center ${isActive ? 'bg-ring/35' : 'bg-transparent hover:bg-ring/20'} ${isHoriz ? 'cursor-col-resize' : 'cursor-row-resize'}`}
      onpointerdown={(ev) => onResizerPointerDown(ev, rz)}
      onpointermove={(ev) => onResizerPointerMove(ev, rz)}
      onpointerup={onResizerPointerUp}
      onpointercancel={onResizerPointerUp}
      ondblclick={() => onResizerDoubleClick(rz)}
      onkeydown={(ev) => onResizerKeyDown(ev, rz)}>
      <box
        class={`rounded-full ${isActive ? 'bg-ring' : 'bg-border/60'} ${isHoriz ? 'w-0.5 h-8' : 'h-0.5 w-8'}`} />
    </box>
  {/each}

  <!-- Layer 4: Closing tab exit clones, gliding drop ghost, and floating drag chip -->
  {#each tabExitClones as c (c.key)}
    <box
      objectName={`tab-exit-clone-${c.tabId}`}
      x={c.x}
      y={c.y}
      width={c.w}
      height={c.h}
      class={`absolute pointer-events-none flex flex-row items-center px-2 rounded border transition duration-150 ease-out ${c.wasActive ? 'bg-accent border-input' : 'bg-muted border-border'} ${c.exiting ? 'opacity-0 scale-90' : 'opacity-100 scale-100'}`}>
      <text class={`text-xs ${c.wasActive ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>{c.title}</text>
    </box>
  {/each}

  {#if dragState && dragState.active}
    {#if dragState.hover && ghostPos}
      {@const h = dragState.hover}
      <box
        objectName="drop-ghost"
        x={ghostPos.x}
        y={ghostPos.y}
        width={ghostPos.w}
        height={ghostPos.h}
        class={`absolute pointer-events-none ${h.kind === 'tabbar' ? 'bg-ring rounded-sm' : h.blocked ? 'rounded-md border-2 border-destructive bg-destructive/20' : 'rounded-md border-2 border-ring bg-ring/20'}`} />
    {/if}
    <box
      objectName="drag-chip"
      x={dragState.px - dragState.grabOffsetX}
      y={dragState.py - dragState.grabOffsetY}
      class="absolute pointer-events-none rounded border border-ring bg-accent px-2 py-1 opacity-95">
      <text class="text-xs font-medium text-foreground">{viewTitle(dragState.activeTabId)}</text>
    </box>
  {/if}

  {#if benchMode}
    <button
      objectName="bench-step"
      class="absolute w-px h-px opacity-0"
      x={0}
      y={0}
      width={1}
      height={1}
      onclick={runBenchStep}></button>
    <text
      objectName="bench-stats"
      class="absolute opacity-0"
      x={0}
      y={0}>{`moved=${benchMoved} ratioRange=${benchMinR.toFixed(4)}..${benchMaxR.toFixed(4)}`}</text>
  {/if}
</box>
