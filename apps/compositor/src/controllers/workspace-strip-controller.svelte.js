import { slideFrame, slidePlan } from '../motion/workspace-motion.js'
import { computeWorkspaceStripLayout, estimateTabExpandedWidth } from '../layout/tab-strip-layout.js'
import { createTabPillController } from './tab-pill-controller.svelte.js'

/**
 * Workspace tab-strip motion: deck slide and SEased lockstep button geometry +
 * borderless sliding highlight pill. Desk/config mutation stays in App.svelte.
 */
export function createWorkspaceStripController(host) {
  let wsOutgoing = $state(null)
  let wsIncomingX = $state(0)
  let wsOutgoingX = $state(0)
  let wsAnimRaf = 0
  const wsButtonNodes = new Map()
  const wsLabelNodes = new Map()
  let wsStripNode = null
  let wsSyncTimer = 0
  let lastBtnHeight = null

  function measureStripTargets() {
    const count = host.getDeskCount()
    if (count <= 0) return null
    const indices = []
    for (let i = 0; i < count; i++) indices.push(i)
    const collapseInactiveTabs = host.getCollapseInactiveTabs()
    const btnH = host.isMobileShell() ? 32 : 24
    const names = host.getDeskNames()
    const renamingIdx = host.getRenamingIndex()
    return computeWorkspaceStripLayout({
      items: indices,
      activeIndex: host.getActiveDesk(),
      collapseInactiveTabs,
      buttonHeight: btnH,
      collapsedWidth: btnH,
      gap: 4,
      isItemExpanded: (di, _i, isActive) => isActive || !collapseInactiveTabs || renamingIdx === di,
      resolveExpandedWidth: (di) => {
        if (renamingIdx === di) return 126
        const ln = wsLabelNodes.get(di)
        const lw = ln ? host.getIntrinsicWidth(ln) : 0
        // border(2) + px-2(16) + icon(12) + gap(6) = 36 + label width
        return lw > 0 ? Math.ceil(lw) + 36 : estimateTabExpandedWidth(names[di] || `Workspace ${di + 1}`, btnH, 168, false)
      }
    })
  }

  const pills = createTabPillController({
    getPaneList: () => [{ id: 'ws', w: host.getBarWidthPx() }],
    measureActiveRect: () => measureStripTargets()?.pill ?? null,
    measureStripTargets: () => measureStripTargets(),
    getTabMotion: () => host.getTabMotion(),
    getCollapseInactiveTabs: () => host.getCollapseInactiveTabs(),
    nowMs: host.nowMs,
    requestFrame: host.requestFrame,
    cancelFrame: host.cancelFrame
  })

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

  function attachLabel(di) {
    return (node) => {
      wsLabelNodes.set(di, node)
      return () => {
        if (wsLabelNodes.get(di) === node) wsLabelNodes.delete(di)
      }
    }
  }

  function focusButton(di) {
    host.setTimeout(() => {
      const node = wsButtonNodes.get(di)
      if (node) host.focus(node)
    }, 0)
  }

  function attachStrip(node) {
    wsStripNode = node
    scheduleSync()
    return () => {
      if (wsStripNode === node) wsStripNode = null
    }
  }

  function syncTabs() {
    const btnH = host.isMobileShell() ? 32 : 24
    const snapMode =
      pills.size === 0 ||
      tabMotion().snap ||
      host.getStructuralSnap() ||
      (lastBtnHeight !== null && lastBtnHeight !== btnH)
    lastBtnHeight = btnH
    if (snapMode) pills.snapAll()
    else pills.animate('pointer')
  }

  function scheduleSync() {
    if (wsSyncTimer) host.clearTimeout(wsSyncTimer)
    wsSyncTimer = host.setTimeout(() => {
      wsSyncTimer = 0
      syncTabs()
    }, 0)
  }

  function clampReducedMotion() {
    pills.snapAll()
  }

  function dispose() {
    if (wsSyncTimer) host.clearTimeout(wsSyncTimer)
    if (wsAnimRaf) host.cancelFrame(wsAnimRaf)
    pills.cancel()
    wsSyncTimer = 0
    wsAnimRaf = 0
  }

  return {
    get wsOutgoing() { return wsOutgoing },
    get wsIncomingX() { return wsIncomingX },
    get wsOutgoingX() { return wsOutgoingX },
    get wsPillRect() { return pills.get('ws') },
    getTab(di) { return pills.getTab('ws', di) },
    get stripWidth() { return pills.getStripWidth('ws') },
    stopSlide,
    beginDeskSwitch,
    attachButton,
    attachLabel,
    focusButton,
    attachStrip,
    scheduleSync,
    snapPill: () => pills.snapAll(),
    clampReducedMotion,
    dispose
  }
}
