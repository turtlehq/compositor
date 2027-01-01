import { untrack } from 'svelte'
import { TAB_PILL_FOLLOW_GRACE_MS } from '../motion/tab-motion.js'
import {
  createEased,
  aimEased,
  easedMoving,
  easedValue,
  createEasedRect,
  aimEasedRect,
  easedRectMoving,
  sampleEasedRect
} from '../motion/eased.js'

/**
 * Shared interruptible SEased strip + highlight-pill controller across
 * Stage, GroupContent, workspace tabs, and the icon rail (mirrors
 * grouped-tabs-css_aid.html's SEased: every item's rect (x, y, w, h),
 * sliding active/peek highlight fills, and strip extent interpolate in lockstep
 * on one curve, duration, and RAF loop, retargeting mid-flight and snapping on resize).
 */
export function createTabPillController(opts) {
  let pillRects = $state(new Map())
  let peekRects = $state(new Map())
  let tabRects = $state(new Map()) // paneId:tabId -> { x, y, w, h, opacity }
  let stripWidths = $state(new Map()) // paneId -> contentW

  const pillEased = new Map() // paneId -> SEasedRect
  const peekEased = new Map() // paneId -> SEasedRect
  const tabEased = new Map() // paneId:tabId -> { r: SEasedRect, o: SEased }
  const stripEased = new Map() // paneId -> SEased
  const paneWidths = new Map() // paneId -> last measured extent

  let pillRaf = 0
  let pillFollowUntil = 0
  let suppressGlide = false
  let activeCurve = null

  function measureAllTargets() {
    const cur = new Map()
    const peeks = new Map()
    const widths = new Map()
    const strips = new Map()
    const list = opts.getPaneList()
    for (let i = 0; i < list.length; i++) {
      const pane = list[i]
      widths.set(pane.id, pane.w ?? 0)
      if (opts.measureStripTargets) {
        const st = opts.measureStripTargets(pane)
        if (st) {
          strips.set(pane.id, st)
          if (st.pill) cur.set(pane.id, st.pill)
          if (st.peekPill) peeks.set(pane.id, st.peekPill)
          continue
        }
      }
      const rect = opts.measureActiveRect(pane)
      if (rect) cur.set(pane.id, rect)
    }
    return { targets: cur, peeks, widths, strips }
  }

  function snapAllTo({ targets, peeks, widths, strips }) {
    cancel()
    pillEased.clear()
    peekEased.clear()
    tabEased.clear()
    stripEased.clear()
    paneWidths.clear()

    const nextTabs = new Map()
    const nextStrips = new Map()
    const nextPeeks = new Map()

    targets.forEach((rect, paneId) => pillEased.set(paneId, createEasedRect(rect)))
    peeks.forEach((rect, paneId) => {
      peekEased.set(paneId, createEasedRect(rect))
      nextPeeks.set(paneId, rect)
    })
    widths.forEach((w, paneId) => paneWidths.set(paneId, w))
    strips.forEach((st, paneId) => {
      stripEased.set(paneId, createEased(st.contentW))
      nextStrips.set(paneId, st.contentW)
      for (let i = 0; i < st.items.length; i++) {
        const it = st.items[i]
        const rect = { x: it.x, y: it.y ?? 0, w: it.w, h: it.h ?? st.pill?.h ?? it.w }
        tabEased.set(paneId + ':' + it.id, { r: createEasedRect(rect), o: createEased(1) })
        nextTabs.set(paneId + ':' + it.id, { ...rect, opacity: 1 })
      }
    })

    pillRects = targets
    peekRects = nextPeeks
    tabRects = nextTabs
    stripWidths = nextStrips
  }

  function pruneStaleKeys(targets, peeks, strips) {
    const liveTabKeys = new Set()
    strips.forEach((st, paneId) => {
      for (let i = 0; i < st.items.length; i++) liveTabKeys.add(paneId + ':' + st.items[i].id)
    })
    for (const id of [...pillEased.keys()]) {
      if (!targets.has(id)) {
        pillEased.delete(id)
        paneWidths.delete(id)
      }
    }
    for (const id of [...peekEased.keys()]) {
      if (!peeks.has(id)) peekEased.delete(id)
    }
    for (const id of [...stripEased.keys()]) {
      if (!strips.has(id)) stripEased.delete(id)
    }
    for (const k of [...tabEased.keys()]) {
      if (!liveTabKeys.has(k)) tabEased.delete(k)
    }
  }

  function stepStripState(measured, now, dur, curve, prevRects, before) {
    const { targets, peeks, widths, strips } = measured
    const nextPills = new Map()
    const nextPeeks = new Map()
    const nextTabs = new Map()
    const nextStrips = new Map()
    let moving = false

    const resizedByPane = new Map()
    widths.forEach((curW, paneId) => {
      const prevW = paneWidths.get(paneId)
      const resized = prevW !== undefined && Math.abs(curW - prevW) > 0.5
      resizedByPane.set(paneId, resized)
      paneWidths.set(paneId, curW)
    })

    targets.forEach((t, paneId) => {
      const resized = Boolean(resizedByPane.get(paneId))
      let eased = pillEased.get(paneId)
      if (!eased || (prevRects && !easedRectMoving(eased, now))) {
        let prev = prevRects?.get(paneId)
        if (before && opts.resolvePrevRect) {
          const pane = opts.getPaneList().find((p) => p.id === paneId)
          if (pane) {
            const snap = opts.resolvePrevRect(pane, before)
            if (snap) prev = snap
          }
        }
        eased = createEasedRect(!prev || resized ? t : prev)
        pillEased.set(paneId, eased)
        if (!prev || resized) {
          nextPills.set(paneId, t)
          return
        }
      }
      if (aimEasedRect(eased, t, now, dur, curve, resized)) moving = true
      nextPills.set(paneId, sampleEasedRect(eased, now, curve))
    })

    peeks.forEach((t, paneId) => {
      const resized = Boolean(resizedByPane.get(paneId))
      let eased = peekEased.get(paneId)
      if (!eased || resized) {
        eased = createEasedRect(t)
        peekEased.set(paneId, eased)
        nextPeeks.set(paneId, t)
      } else {
        if (aimEasedRect(eased, t, now, dur, curve, resized)) moving = true
        nextPeeks.set(paneId, sampleEasedRect(eased, now, curve))
      }
    })

    strips.forEach((st, paneId) => {
      const resized = Boolean(resizedByPane.get(paneId))
      let sE = stripEased.get(paneId)
      if (!sE || resized) {
        sE = createEased(st.contentW)
        stripEased.set(paneId, sE)
        nextStrips.set(paneId, st.contentW)
      } else {
        if (aimEased(sE, st.contentW, now, dur, curve, resized)) moving = true
        nextStrips.set(paneId, easedValue(sE, now, curve))
      }

      for (let i = 0; i < st.items.length; i++) {
        const it = st.items[i]
        const target = { x: it.x, y: it.y ?? 0, w: it.w, h: it.h ?? st.pill?.h ?? it.w }
        const key = paneId + ':' + it.id
        let tE = tabEased.get(key)
        if (!tE) {
          const growH = st.axis === 'y'
          const startRect = resized
            ? target
            : {
                x: target.x,
                y: target.y,
                w: growH ? target.w : Math.max(12, target.w * 0.4),
                h: growH ? Math.max(12, target.h * 0.4) : target.h
              }
          tE = { r: createEasedRect(startRect), o: createEased(resized ? 1 : 0.35) }
          tabEased.set(key, tE)
        }
        if (aimEasedRect(tE.r, target, now, dur, curve, resized)) moving = true
        if (aimEased(tE.o, 1, now, dur, curve, resized, 0.01)) moving = true
        nextTabs.set(key, {
          ...sampleEasedRect(tE.r, now, curve),
          opacity: easedValue(tE.o, now, curve)
        })
      }
    })

    pruneStaleKeys(targets, peeks, strips)
    pillRects = nextPills
    peekRects = nextPeeks
    tabRects = nextTabs
    stripWidths = nextStrips
    return moving
  }

  function cancel() {
    if (pillRaf) {
      opts.cancelFrame(pillRaf)
      pillRaf = 0
    }
    pillFollowUntil = 0
  }

  function anyMoving(now) {
    for (const r of pillEased.values()) if (easedRectMoving(r, now)) return true
    for (const r of peekEased.values()) if (easedRectMoving(r, now)) return true
    for (const t of tabEased.values()) if (easedRectMoving(t.r, now) || easedMoving(t.o, now)) return true
    for (const s of stripEased.values()) if (easedMoving(s, now)) return true
    return false
  }

  const api = {
    get(paneId) { return pillRects.get(paneId) },
    getPeek(paneId) { return peekRects.get(paneId) },
    getTab(paneId, tabId) { return tabRects.get(paneId + ':' + tabId) ?? null },
    getStripWidth(paneId) { return stripWidths.get(paneId) ?? null },
    has(paneId) { return pillRects.has(paneId) },
    get size() { return pillRects.size },
    get hasActiveTweens() { return pillRaf !== 0 && anyMoving(opts.nowMs()) },
    setSingle(paneId, rect) {
      untrack(() => {
        pillEased.set(paneId, createEasedRect(rect))
        const next = new Map(pillRects)
        next.set(paneId, rect)
        pillRects = next
      })
    },
    suppressNextGlide() { suppressGlide = true },
    clearSuppress() { suppressGlide = false },
    cancel,
    snapAll() {
      untrack(() => {
        const m = measureAllTargets()
        snapAllTo(m)
        opts.onAfterSnap?.(m.targets, api)
      })
    },
    animate(cause, before = null) {
      untrack(() => {
        const measured = measureAllTargets()
        let prevRects = pillRects
        if (before && opts.recoverMissingPrev) prevRects = opts.recoverMissingPrev(prevRects, before)
        const tabMotion = opts.getTabMotion()
        const collapseInactiveTabs = opts.getCollapseInactiveTabs()
        const snapNow =
          suppressGlide ||
          tabMotion.snap ||
          Boolean(opts.shouldSnapExtra?.()) ||
          prevRects.size === 0
        if (snapNow) {
          suppressGlide = false
          snapAllTo(measured)
          return
        }

        const now = opts.nowMs()
        const dur = Math.max(1, tabMotion.durationMs)
        activeCurve = tabMotion.curve
        pillFollowUntil = collapseInactiveTabs ? now + tabMotion.durationMs + TAB_PILL_FOLLOW_GRACE_MS : 0

        const moving = stepStripState(measured, now, dur, activeCurve, prevRects, before)
        if (!moving && pillFollowUntil <= 0) {
          cancel()
          return
        }
        if (!pillRaf) pillRaf = opts.requestFrame(step)

        function step() {
          pillRaf = 0
          const tNow = opts.nowMs()
          const motion = opts.getTabMotion()
          const stillMoving = stepStripState(
            measureAllTargets(),
            tNow,
            Math.max(1, motion.durationMs),
            motion.curve || activeCurve,
            null,
            null
          )
          if (stillMoving || (opts.getCollapseInactiveTabs() && tNow < pillFollowUntil)) {
            pillRaf = opts.requestFrame(step)
            return
          }
          opts.onFollowSettled?.()
        }
      })
    }
  }

  return api
}
