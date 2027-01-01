import { TAB_PILL_FOLLOW_GRACE_MS } from '../motion/tab-motion.js'

/**
 * Shared interruptible duration-based active-tab pill controller across
 * Stage.svelte and GroupContent.svelte.
 */
export function createTabPillController(opts) {
  let pillRects = $state(new Map())
  const pillTweens = new Map()
  let pillRaf = 0
  let pillFollowUntil = 0
  let suppressGlide = false

  function measureAllTargets() {
    const cur = new Map()
    const list = opts.getPaneList()
    for (let i = 0; i < list.length; i++) {
      const pane = list[i]
      const rect = opts.measureActiveRect(pane)
      if (rect) cur.set(pane.id, rect)
    }
    return cur
  }

  function cancel() {
    if (pillRaf) {
      opts.cancelFrame(pillRaf)
      pillRaf = 0
    }
    pillTweens.clear()
    pillFollowUntil = 0
  }

  const api = {
    get(paneId) {
      return pillRects.get(paneId)
    },
    has(paneId) {
      return pillRects.has(paneId)
    },
    get size() {
      return pillRects.size
    },
    get hasActiveTweens() {
      return pillTweens.size > 0
    },
    setSingle(paneId, rect) {
      const next = new Map(pillRects)
      next.set(paneId, rect)
      pillRects = next
    },
    suppressNextGlide() {
      suppressGlide = true
    },
    clearSuppress() {
      suppressGlide = false
    },
    cancel,
    snapAll() {
      cancel()
      const next = measureAllTargets()
      pillRects = next
      opts.onAfterSnap?.(next, api)
    },
    animate(cause, before = null) {
      const targets = measureAllTargets()
      let prevRects = pillRects
      if (before && opts.recoverMissingPrev) {
        prevRects = opts.recoverMissingPrev(prevRects, before)
      }
      const tabMotion = opts.getTabMotion()
      const collapseInactiveTabs = opts.getCollapseInactiveTabs()
      const snapNow =
        suppressGlide ||
        tabMotion.snap ||
        Boolean(opts.shouldSnapExtra?.()) ||
        prevRects.size === 0
      if (snapNow) {
        suppressGlide = false
        cancel()
        pillRects = targets
        return
      }

      const nextImmediate = new Map(prevRects)
      const startedAt = opts.nowMs()
      const dur = Math.max(1, tabMotion.durationMs)
      const curve = tabMotion.curve
      if (collapseInactiveTabs) pillFollowUntil = startedAt + tabMotion.durationMs + TAB_PILL_FOLLOW_GRACE_MS
      else pillFollowUntil = 0

      targets.forEach((t, paneId) => {
        const prev = prevRects.get(paneId)
        if (!prev) {
          pillTweens.delete(paneId)
          nextImmediate.set(paneId, t)
          return
        }
        if (
          Math.abs(prev.x - t.x) > 0.5 ||
          Math.abs(prev.w - t.w) > 0.5 ||
          Math.abs(prev.y - t.y) > 0.5 ||
          Math.abs(prev.h - t.h) > 0.5
        ) {
          pillTweens.set(paneId, { from: { ...prev }, startedAt })
        } else {
          pillTweens.delete(paneId)
          nextImmediate.set(paneId, t)
        }
      })
      for (const id of [...pillTweens.keys()]) {
        if (!targets.has(id)) pillTweens.delete(id)
      }
      if (pillTweens.size === 0) {
        pillRects = targets
        if (pillFollowUntil > 0 && !pillRaf) pillRaf = opts.requestFrame(followStep)
        return
      }
      pillRects = nextImmediate
      if (!pillRaf) pillRaf = opts.requestFrame(step)

      function step() {
        pillRaf = 0
        const now = opts.nowMs()
        const curTargets = measureAllTargets()
        const next = new Map()
        curTargets.forEach((t, paneId) => {
          const tw = pillTweens.get(paneId)
          if (!tw) {
            next.set(paneId, t)
            return
          }
          const raw = Math.min(1, (now - tw.startedAt) / dur)
          if (raw >= 1) {
            pillTweens.delete(paneId)
            next.set(paneId, t)
          } else {
            const eased = curve(raw)
            next.set(paneId, {
              x: tw.from.x + (t.x - tw.from.x) * eased,
              y: tw.from.y + (t.y - tw.from.y) * eased,
              w: tw.from.w + (t.w - tw.from.w) * eased,
              h: tw.from.h + (t.h - tw.from.h) * eased
            })
          }
        })
        for (const id of [...pillTweens.keys()]) {
          if (!curTargets.has(id)) pillTweens.delete(id)
        }
        pillRects = next
        if (pillTweens.size === 0) {
          if (opts.getCollapseInactiveTabs() && now < pillFollowUntil) {
            pillRaf = opts.requestFrame(followStep)
            return
          }
          pillRaf = 0
          return
        }
        pillRaf = opts.requestFrame(step)
      }

      function followStep() {
        pillRaf = 0
        const now = opts.nowMs()
        const curTargets = measureAllTargets()
        if (pillTweens.size === 0) {
          pillRects = curTargets
          if (opts.getCollapseInactiveTabs() && now < pillFollowUntil) {
            pillRaf = opts.requestFrame(followStep)
          }
          return
        }
        pillRaf = opts.requestFrame(step)
      }
    }
  }

  return api
}
