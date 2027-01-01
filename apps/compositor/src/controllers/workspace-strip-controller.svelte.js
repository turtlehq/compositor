import { computeTabFlipDeltas } from '@turtle/formula-motion'
import { slideFrame, slidePlan } from '../motion/workspace-motion.js'
import {
  tabEnterFrame,
  tabFlipFrame,
  TAB_FLIP_THRESHOLD_PX,
  TAB_PILL_FOLLOW_GRACE_MS
} from '../motion/tab-motion.js'

/**
 * Workspace tab-strip motion: deck slide, enter/FLIP, active pill, and
 * measured button attachment. Desk/config mutation stays in App.svelte.
 */
export function createWorkspaceStripController(host) {
  let wsOutgoing = $state(null)
  let wsIncomingX = $state(0)
  let wsOutgoingX = $state(0)
  let wsAnimRaf = 0
  const wsButtonNodes = new Map()
  let wsStripNode = null
  let wsLastRects = new Map()
  let wsSyncTimer = 0
  let wsFlipRaf = 0
  let wsPillRaf = 0
  let wsPillRect = $state(null)
  let wsFlipDx = $state(new Map())
  let wsEnterRaf = 0
  let wsEntering = $state(new Map())
  let wsPillFollowUntil = 0

  function tabMotion() {
    return host.getTabMotion()
  }

  function stopSlide() {
    if (wsAnimRaf) {
      host.cancelFrame(wsAnimRaf)
      wsAnimRaf = 0
    }
    wsOutgoing = null
    wsIncomingX = 0
    wsOutgoingX = 0
  }

  function beginDeskSwitch({ oldIndex, nextIndex, oldConfig }) {
    if (wsAnimRaf) {
      host.cancelFrame(wsAnimRaf)
      wsAnimRaf = 0
    }
    const prevIncomingX = wsIncomingX
    const motion = tabMotion()
    const animated = !motion.snap && host.getWsWidthPx() > 0
    if (!animated) {
      wsOutgoing = null
      wsIncomingX = 0
      wsOutgoingX = 0
      return
    }
    const plan = slidePlan({ activeIndex: oldIndex, incomingX: prevIncomingX, nextIndex })
    wsOutgoing = { config: oldConfig }
    wsIncomingX = plan.incomingStartX
    wsOutgoingX = plan.outgoingStartX
    const startedAt = host.nowMs()
    const durationMs = motion.durationMs
    const curve = motion.curve
    const step = () => {
      const frame = slideFrame({
        startIncomingX: plan.incomingStartX,
        startOutgoingX: plan.outgoingStartX,
        endOutgoingX: plan.outgoingEndX,
        elapsedMs: host.nowMs() - startedAt,
        durationMs,
        curve
      })
      wsIncomingX = frame.incomingX
      wsOutgoingX = frame.outgoingX
      if (!frame.done) {
        wsAnimRaf = host.requestFrame(step)
      } else {
        wsAnimRaf = 0
        wsIncomingX = 0
        wsOutgoingX = 0
        wsOutgoing = null
      }
    }
    step()
  }

  function attachButton(di) {
    return (node) => {
      wsButtonNodes.set(di, node)
      return () => {
        if (wsButtonNodes.get(di) === node) wsButtonNodes.delete(di)
      }
    }
  }

  function focusButton(di) {
    host.setTimeout(() => {
      const node = wsButtonNodes.get(di)
      if (node) host.focus(node)
    }, 0)
  }

  function stepEntering() {
    wsEnterRaf = 0
    if (wsEntering.size === 0) return
    const now = host.nowMs()
    let animating = false
    const next = new Map()
    wsEntering.forEach((entry, di) => {
      const frame = tabEnterFrame(now - entry.startedAt, entry.durationMs, entry.curveName)
      if (frame.done) return
      animating = true
      next.set(di, { ...entry, eased: frame.eased })
    })
    wsEntering = next
    if (animating) wsEnterRaf = host.requestFrame(stepEntering)
  }

  function markEntering(index) {
    const motion = tabMotion()
    if (host.getStructuralSnap() || motion.snap) return
    const next = new Map(wsEntering)
    next.set(index, {
      startedAt: host.nowMs(),
      durationMs: motion.durationMs,
      curveName: motion.curveName,
      eased: 0
    })
    wsEntering = next
    if (!wsEnterRaf) wsEnterRaf = host.requestFrame(stepEntering)
  }

  function attachStrip(node) {
    wsStripNode = node
    scheduleSync()
    return () => {
      if (wsStripNode === node) wsStripNode = null
    }
  }

  function measureTabs() {
    const out = new Map()
    if (!wsStripNode) return out
    const sr = host.getRect(wsStripNode)
    for (const [di, node] of wsButtonNodes) {
      const r = host.getRect(node)
      if (!(r.width > 0.5 && r.height > 0.5)) continue
      out.set(di, { x: r.x - sr.x, y: r.y - sr.y, w: r.width, h: r.height })
    }
    return out
  }

  function startFlip(deltas) {
    if (wsFlipRaf) {
      host.cancelFrame(wsFlipRaf)
      wsFlipRaf = 0
    }
    const motion = tabMotion()
    if (host.getStructuralSnap() || motion.snap) {
      wsFlipDx = new Map()
      return
    }
    const startedAt = host.nowMs()
    const dur = Math.max(1, motion.durationMs)
    const curve = motion.curve
    const step = () => {
      const frame = tabFlipFrame(1, host.nowMs() - startedAt, dur, curve)
      if (frame.done) {
        wsFlipDx = new Map()
        wsFlipRaf = 0
        return
      }
      const rem = 1 - frame.eased
      const next = new Map()
      deltas.forEach((dx, di) => {
        const cur = Math.round(dx * rem)
        if (cur !== 0) next.set(di, cur)
      })
      wsFlipDx = next
      wsFlipRaf = host.requestFrame(step)
    }
    step()
  }

  function measurePillTarget() {
    if (!wsStripNode) return null
    const sr = host.getRect(wsStripNode)
    const node = wsButtonNodes.get(host.getActiveDesk())
    if (!node) return null
    const r = host.getRect(node)
    if (!(r.width > 0.5 && r.height > 0.5)) return null
    return { x: r.x - sr.x, y: r.y - sr.y, w: r.width, h: r.height }
  }

  function snapPill() {
    if (wsPillRaf) {
      host.cancelFrame(wsPillRaf)
      wsPillRaf = 0
    }
    wsPillFollowUntil = 0
    const target = measurePillTarget()
    if (target) wsPillRect = target
  }

  function animatePill(target) {
    if (wsPillRaf) {
      host.cancelFrame(wsPillRaf)
      wsPillRaf = 0
    }
    const motion = tabMotion()
    const collapse = host.getCollapseInactiveTabs()
    const prev = wsPillRect
    const same =
      prev &&
      Math.abs(prev.x - target.x) <= 0.5 &&
      Math.abs(prev.y - target.y) <= 0.5 &&
      Math.abs(prev.w - target.w) <= 0.5 &&
      Math.abs(prev.h - target.h) <= 0.5
    if (!prev || motion.snap || same) {
      wsPillRect = target
      return
    }
    const from = { ...prev }
    const startedAt = host.nowMs()
    const dur = Math.max(1, motion.durationMs)
    const curve = motion.curve
    if (collapse) wsPillFollowUntil = startedAt + motion.durationMs + TAB_PILL_FOLLOW_GRACE_MS
    else wsPillFollowUntil = 0
    const step = () => {
      wsPillRaf = 0
      const now = host.nowMs()
      const raw = Math.min(1, (now - startedAt) / dur)
      const eased = curve(raw)
      const currentTarget = measurePillTarget() ?? target
      if (raw >= 1) {
        wsPillRect = currentTarget
        if (host.getCollapseInactiveTabs() && now < wsPillFollowUntil) {
          wsPillRaf = host.requestFrame(followStep)
        }
        return
      }
      wsPillRect = {
        x: from.x + (currentTarget.x - from.x) * eased,
        y: from.y + (currentTarget.y - from.y) * eased,
        w: from.w + (currentTarget.w - from.w) * eased,
        h: from.h + (currentTarget.h - from.h) * eased
      }
      wsPillRaf = host.requestFrame(step)
    }
    const followStep = () => {
      wsPillRaf = 0
      const now = host.nowMs()
      const currentTarget = measurePillTarget()
      if (currentTarget) wsPillRect = currentTarget
      if (host.getCollapseInactiveTabs() && now < wsPillFollowUntil) {
        wsPillRaf = host.requestFrame(followStep)
      }
    }
    if (!wsPillRaf) wsPillRaf = host.requestFrame(step)
  }

  function syncTabs() {
    if (!wsStripNode) return
    const next = measureTabs()
    if (next.size === 0) return
    const prevLefts = new Map()
    wsLastRects.forEach((r, di) => prevLefts.set(di, r.x))
    const nextLefts = new Map()
    next.forEach((r, di) => nextLefts.set(di, r.x))
    const deltas = computeTabFlipDeltas(prevLefts, nextLefts, TAB_FLIP_THRESHOLD_PX)
    const motion = tabMotion()
    if (wsLastRects.size > 0 && !host.getStructuralSnap() && !motion.snap && deltas.size > 0) {
      startFlip(deltas)
    } else {
      if (wsFlipRaf) {
        host.cancelFrame(wsFlipRaf)
        wsFlipRaf = 0
      }
      wsFlipDx = new Map()
    }
    const target = next.get(host.getActiveDesk()) ?? null
    if (target) animatePill(target)
    wsLastRects = next
  }

  function scheduleSync() {
    if (wsSyncTimer) host.clearTimeout(wsSyncTimer)
    wsSyncTimer = host.setTimeout(() => {
      wsSyncTimer = 0
      syncTabs()
    }, 0)
  }

  function clampReducedMotion() {
    if (wsFlipRaf) {
      host.cancelFrame(wsFlipRaf)
      wsFlipRaf = 0
    }
    if (wsPillRaf) {
      host.cancelFrame(wsPillRaf)
      wsPillRaf = 0
    }
    if (wsEnterRaf) {
      host.cancelFrame(wsEnterRaf)
      wsEnterRaf = 0
    }
    wsFlipDx = new Map()
    wsEntering = new Map()
    wsPillFollowUntil = 0
    snapPill()
    const measured = measureTabs()
    if (measured.size > 0) wsLastRects = measured
  }

  function dispose() {
    if (wsSyncTimer) host.clearTimeout(wsSyncTimer)
    if (wsFlipRaf) host.cancelFrame(wsFlipRaf)
    if (wsPillRaf) host.cancelFrame(wsPillRaf)
    if (wsEnterRaf) host.cancelFrame(wsEnterRaf)
    if (wsAnimRaf) host.cancelFrame(wsAnimRaf)
    wsSyncTimer = 0
    wsFlipRaf = 0
    wsPillRaf = 0
    wsEnterRaf = 0
    wsAnimRaf = 0
  }

  return {
    get wsOutgoing() { return wsOutgoing },
    get wsIncomingX() { return wsIncomingX },
    get wsOutgoingX() { return wsOutgoingX },
    get wsPillRect() { return wsPillRect },
    get wsFlipDx() { return wsFlipDx },
    get wsEntering() { return wsEntering },
    stopSlide,
    beginDeskSwitch,
    attachButton,
    focusButton,
    markEntering,
    attachStrip,
    scheduleSync,
    snapPill,
    clampReducedMotion,
    dispose
  }
}
