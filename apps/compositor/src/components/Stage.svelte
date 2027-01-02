<script>
  import { untrack } from 'svelte'
  import {
    getIntrinsicWidth,
    getRect,
    getSize,
    onMoved,
    onViewportResize,
    onWindowBlur,
    onWindowKeyDown,
    onWheelOver,
    pointOf,
    releasePointerCapture,
    setPointerCapture,
  } from '#platform'
  import { PRESS_ICON_MOTION } from '@turtle/svelte-qml/bits/mount-motion.js'
  import Grip from '@turtle/svelte-qml/ui/resizable/Grip.svelte'
  import PopupMenu from '@turtle/svelte-qml/ui/menu/PopupMenu.svelte'
  import { menuRegistry } from '../contributions/index.js'
  import { createPaneActions } from '../controllers/stage-actions.js'
  import { flattenedEdgeSlot, moveTabInFlattenedOrder, nextFlattenedSlot } from '../layout/flattened-tab-order.js'
  import { onMotionChange, prefersReducedMotion } from '@turtle/svelte-qml/theme/motion.js'
  import { tick as hapticTick } from '@turtle/svelte-qml/haptics.js'
  import { createForceDragController } from '../controllers/force-drag-controller.js'
  import { activateFlattenedSlot as activateFlattenedSlotIn } from '../controllers/flattened-focus.js'
  import { classifyWheel, retargetDestination, sampleWheelScroll, wheelDurationMs, wheelShouldHandle } from '../motion/scroll-motion.js'
  import { curveByName, shouldSnapLayout } from '../motion/group-motion.js'
  import { easeTab, formulaSheetRevision, subscribeFormulaSheet } from '../motion/formula-sheet.js'
  import {
    resolveTabMotion,
    createTabSlideTrack,
    appendTabContentSlideViews,
    startTabContentSlide,
    tabEnterClass,
    tabEnterFrame,
    tabCloseFrame,
    retireFrame,
    TAB_CLOSE_CLEANUP_GRACE_MS,
    TAB_CLOSE_SCALE_DELTA,
    TAB_PILL_DRAG_OPACITY,
    TAB_PILL_OPACITY_MS,
    TAB_CLOSE_REVEAL_MS,
    PILL_FOLLOW_MS,
    RETIRE_DURATION_MS,
    RETIRE_SCALE,
    RETIRE_CLEANUP_GRACE_MS,
    OVERFLOW_OPACITY_MS,
    OVERFLOW_TRANSFORM_MS,
    SHAKE_TRANSLATE_MS,
    SHAKE_RING_MS,
    SHAKE_AMPLITUDE_PX
  } from '../motion/tab-motion.js'
  import {
    applySplitRatio,
    canSplitRect,
    cloneConfig,
    collectTabViewIds,
    commitDropHover,
    computeDropHover,
    computeLayoutRects,
    ensureTabGroupIds,
    findFirstTabGroup,
    findPaneById,
    isPaneGrouped,
    inferPaneEntrySide,
    pointerToSplitRatio,
    resolveEffectiveMotion,
    toggleMaximizedView,
  } from '@turtle.tech/compositor'
  import {
    computeClippedReflowBox,
    computePaneEntryFromRect,
    computeShakeOffset,
    contentRectForPane,
    createSpringRectState,
    resolveAnimationLeaf,
    springParamsForCurve,
    stepSpringRect,
  } from '@turtle/formula-motion'
  import ViewCard from './ViewCard.svelte'
  import ViewSidebar from './ViewSidebar.svelte'
  import ViewToolbar from './ViewToolbar.svelte'
  import {
    sidebarLayout,
    sidebarOpenKey,
    sidebarSpecsForPane,
    toolbarHeightForPane
  } from '../model/toolbars.js'
  import { createPaneChromeController } from '../controllers/pane-chrome-controller.svelte.js'
  import {
    TAB_COUNTER_PAD,
    activeTabPillRect,
    computeTabStripLayout,
    estimateTabExpandedWidth,
    measurePaneTabLayout,
    overflowCountsFor,
    computeRevealScroll,
    nextStepScrollTarget
  } from '../layout/tab-strip-layout.js'
  import { groupDragPayload, isInvalidGroupTarget, moveGroupInConfig } from '../motion/group-drag.js'
  import { effectivePaneRoot, paneFullscreenActive } from '../layout/pane-fullscreen.js'
  import GroupContent from './GroupContent.svelte'
  import { HL, HL_GLASS, HORIZON_METRICS, MOTION } from '../theme/palette.js'
  import { computeResizeJunctions } from '../layout/junctions.js'
  import { createStageFocusBand } from '../controllers/stage-focus-band.svelte.js'
  import { createClock } from '../model/clock-helpers.js'
  import { resolveViewTitle, resolveViewIcon, resolveViewFavicon } from '../model/view-meta.js'
  import { createResizeController } from '../controllers/resize-controller.svelte.js'
  import { createTabPillController } from '../controllers/tab-pill-controller.svelte.js'
  import { createDropGhostController } from '../controllers/drop-ghost-controller.svelte.js'
  import {
    canInsertPaneAtGutter,
    INSERT_DWELL_MS,
    tabGapInsertion,
    withinDwellSlop
  } from '../layout/insert-affordance.js'

  const DRAG_THRESHOLD_PX = 4
  const PANE_MENU_WIDTH = 232

  let {
    config = $bindable(),
    viewTitles = {},
    viewUris = {},
    resolveEntities = null,
    onOpenEntity = null,
    viewIcons = {},
    viewFavicons = {},
    motion = 'full',
    motionOptions = null,
    material = 'glass',
    rim = 'hairline',
    collapseInactiveTabs = true,
    collapseAllTabs = false,
    rightInset = 0,
    isPinOverlay = false,
    pinMode = 'modal',
    groupLayouts = {},
    onSplitPane,
    onInsertPaneAtGutter,
    onAddTab,
    onAddGroupTab,
    onCloseTab,
    onClosePane,
    onRequestClosePane,
    onPinActiveTab,
    onTogglePinMode,
    onUnpinActive,
    onNewGroupTab,
    onGroupConfigChange,
    onGroupAllocateView,
    onGroupClose,
    onGroupPinView,
    onGroupSplitView,
    onCrossBoundaryDrop,
    onUngroupTabs,
    onGroupPane,
    onStageReady,
    onBeforeReload,
    onFocusView,
    onWorkspaceCycle,
    onMoveTabAcrossWorkspace,
    onContentRects,
    onOccluderRects,
    plainViews = false,
    onPinDragMove,
    onPinDragCancel,
    onPinDragEnd,
    viewToolbars = {},
    viewSidebars = {},
    toolbarHeight = HORIZON_METRICS.toolbarHeight,
    onToolbarAction,
    onToolbarNavigate,
    onSidebarAction,
    onSidebarToggle,
    contextScope = 'main',
    onContextMenu,
    gap = HORIZON_METRICS.gap,
    outerPadding = HORIZON_METRICS.outerPadding,
    panePadding = HORIZON_METRICS.panePadding,
    borderWidth = HORIZON_METRICS.borderWidth,
    tabBarHeight = HORIZON_METRICS.tabBarHeight,
    headerGap = HORIZON_METRICS.headerGap,
    minPaneW = HORIZON_METRICS.minPaneW,
    minPaneH = HORIZON_METRICS.minPaneH,
    resizerHitSize = HORIZON_METRICS.resizerHitSize,
    benchMode = false,
    clock = null,
  } = $props()

  // Optional virtual clock (deterministic keyframe capture); browser/Qt default to real time.
  const {
    nowMs,
    requestFrame,
    cancelFrame,
    setTimeout: clockSetTimeout,
    clearTimeout: clockClearTimeout,
    scheduleTimer,
    cancelTimer,
    clearTimers
  } = createClock(() => clock)

  let stageNode = null
  let stageSize = $state({ width: 1024, height: 620 })
  let dwellPending = null
  let dwellTimerId = 0
  let hoverDwell = $state(null)

  // Effective motion tier: user preference capped by system reduced-motion setting.
  let systemReduced = $state(prefersReducedMotion())
  const effectiveMotion = $derived(resolveEffectiveMotion(motion, systemReduced))
  const motionCfg = $derived({
    tabGeometryMs: Number.isFinite(Number(motionOptions?.tabGeometryMs)) ? Number(motionOptions?.tabGeometryMs) : MOTION.tabGeometryMs,
    tabCurve: motionOptions?.tabCurve ?? MOTION.tabCurve,
    slideCurve: motionOptions?.slideCurve ?? MOTION.slideCurve,
    hoverMs: Number.isFinite(Number(motionOptions?.hoverMs)) ? Number(motionOptions?.hoverMs) : MOTION.hoverMs
  })
  const effectiveHoverMs = $derived(effectiveMotion === 'full' ? motionCfg.hoverMs : 0)
  // Tab-row motion follows the resolved content-slide duration/curve on this surface.
  let formulaRev = $state(formulaSheetRevision())
  $effect(() => subscribeFormulaSheet((rev) => {
    formulaRev = rev
  }))
  const tabMotion = $derived.by(() => {
    formulaRev
    return resolveTabMotion(effectiveMotion, motionCfg, { curveName: motionCfg.tabCurve })
  })
  const structuralSnap = $derived(effectiveMotion !== 'full' || systemReduced)

  // Material tokens: glass (default) uses clear fg-alpha surfaces + lit rim over
  // the blurred workspace backdrop; solid returns the opaque fixture surfaces.
  const isGlass = $derived(material === 'glass')
  const isLitRim = $derived(rim === 'lit')
  const glassLayer2 = HL_GLASS.layer2
  const glassLayer3 = HL_GLASS.layer3
  const glassLayer3Dim = HL_GLASS.layer3Dim
  const glassBorderSubtle = HL_GLASS.borderSubtle
  const glassBorderHover = HL_GLASS.borderHover
  const glassLayer3Hover = HL_GLASS.layer3hover
  const glassTabActive = HL_GLASS.tabActiveBg
  // Active tabs and the L3 content well beneath them share one hairline border.
  const wellBorder = $derived(isGlass ? `border-[${HL_GLASS.borderSubtle}]` : 'border-[var(--hl-frame)]/35')
  // Tab chrome follows each pane's animated tab-bar height (24px, matching workspace tabs; 0 hides it).
  const gripHClass = `h-[${HORIZON_METRICS.tabBarHeight}px]`
  const gripWClass = `w-[${HORIZON_METRICS.tabBarHeight}px]`

  // DOM/QML node registries for pure core drop-hover & FLIP measurement (ADR-0012).
  const tabBarNodes = new Map()
  const tabStripNodes = new Map()
  const tabViewportNodes = new Map()
  const tabNodes = new Map()
  const tabLabelNodes = new Map()
  const groupNodeRegistry = { tabStripNodes, tabNodes }

  // Tab-strip overflow: paneId -> { scrollX, leftCount, rightCount, viewportW, contentW, maxScroll, tabs }
  let overflowByPane = $state(new Map())
  let pendingRevealPanes = new Set()
  let overflowBootstrapped = false

  let dragState = $state(null)
  let groupGhost = $state(null)
  let liveAnnouncement = $state('')
  let activeDragCapture = null
  let focusedPaneId = $state(null)
  let nestedFocusByGroup = $state({})
  let menuPaneId = $state(null)
  let externalDrag = $state(null)

  // ── Motion state (all rAF & timeout handles tracked for clean teardown) ──
  let reflowRaf = 0
  let reflowLastTs = 0
  let shakeRaf = 0
  let scrollRaf = 0
  let enterRaf = 0
  let closeRaf = 0
  let retireRaf = 0
  // paneId:viewId:side -> open override
  let sidebarOpenState = $state(new Map())
  const chrome = createPaneChromeController({
    getViewToolbars: () => viewToolbars,
    getViewSidebars: () => viewSidebars,
    getToolbarHeight: () => toolbarHeight,
    getTabBarHeight: () => tabBarHeight,
    getMetrics: () => ({ panePadding, borderWidth, headerGap, gap }),
    getKeyPrefix: () => 'root:',
    getOpenMap: () => sidebarOpenState,
    setOpenMap: (next) => { sidebarOpenState = next },
    onSidebarToggle: (viewId, side, next, paneId) => onSidebarToggle?.(viewId, side, next, paneId),
    nowMs,
    requestFrame,
    cancelFrame
  })
  // Nested GroupContent panes share their open flags with the stage so leaf
  // view hosts are placed beside open sidebar cards.
  let groupSidebarOpen = $state(new Map())
  // groupId:paneId:side -> animated sidebar presence emitted by GroupContent
  let groupSidebarPresence = $state(new Map())
  const tabWheelPending = new Map()
  const livePaneSprings = new Map() // paneId -> SpringRectState
  const liveViewSprings = new Map() // viewId -> SpringRectState

  let reflowPanes = $state(new Map()) // paneId -> ClippedReflowBox
  let reflowViews = $state(new Map()) // viewId -> ClippedReflowBox
  let enteringPanes = $state(new Set()) // paneId -> opacity-0 on frame 0 for slidefade
  let retiringGhosts = $state([]) // [{ key, paneId, x, y, w, h, title, exiting }]
  let tabExitClones = $state([]) // [{ key, tabId, paneId, x, y, w, h, stageX, stageY, title, wasActive, eased }]
  const dropGhost = createDropGhostController({
    nowMs,
    requestFrame,
    cancelFrame,
    getTabMotion: () => tabMotion,
    getEffectiveMotion: () => effectiveMotion
  })
  let shakeState = $state(null) // { paneId, dx } | null

  // Active tab pill rects in tabbar-local coords: paneId -> Rect
  const pills = createTabPillController({
    getPaneList: () => solved.paneList,
    measureActiveRect: (pane) => measureActiveTabLocalRect(pane),
    measureStripTargets: (pane) => measureStageStripTargets(pane),
    getTabMotion: () => tabMotion,
    getCollapseInactiveTabs: () => collapseInactiveTabs,
    shouldSnapExtra: () => livePaneSprings.size > 0,
    onFollowSettled: () => refreshOverflow(),
    resolvePrevRect: (pane, before) => {
      const prevTabId = before.activeKeys.get(pane.id)
      if (!prevTabId) return null
      const snapScroll = before.scrollX?.get(pane.id) ?? 0
      const snapTabs = before.overflowTabs?.get(pane.id)
      if (snapTabs?.length) {
        const tab = snapTabs.find((t) => t.id === prevTabId)
        if (tab) {
          return {
            x: tab.left - snapScroll,
            y: 0,
            w: tab.w,
            h: chrome.tabbarHeight(pane)
          }
        }
      }
      return measurePillRectForTabId(pane, prevTabId, snapScroll)
    },
    nowMs,
    requestFrame,
    cancelFrame
  })
  const resizer = createResizeController({
    getRootNode: () => stageNode,
    getGap: () => gap,
    onBeforeDown: () => {
      disarmDwell()
      menuPaneId = null
    },
    onHoverMove: (ev, rz) => {
      if (resizer.isJunctionActive || dragState || !onInsertPaneAtGutter) return
      const key = `pane:${rz.id}`
      if (hoverDwell?.key === key) return
      const point = pointInStage(ev)
      if (!point) return
      armDwell(key, point, { kind: 'pane', resizerId: rz.id })
    },
    onHoverLeave: (rz) => {
      cancelDwellKey(`pane:${rz.id}`)
    },
    onLiveResize: () => {
      pills.suppressNextGlide()
      bumpConfig()
    },
    onEqualize: () => {
      captureBefore('pointer')
      bumpConfig()
    },
    onPointerEnd: () => {
      pills.snapAll()
    }
  })
  // Tab-strip signature for pill sync when mutations skip captureBefore (e.g. ⌘T path).
  let pillTrackSig = ''
  let pillLayoutSyncGen = 0
  // Newly added tabs: tabId -> { startedAt, durationMs, curveName, eased }
  let enteringTabs = $state(new Map())
  // Window-tab slide (reveal-underneath): paneId -> slide.
  let tabSlides = $state(new Map())
  const tabSlideTrack = createTabSlideTrack({
    now: nowMs,
    requestFrame,
    cancelFrame,
    setTimeout: clockSetTimeout,
    clearTimeout: clockClearTimeout,
    onChange: (next) => { tabSlides = next },
  })

  let cloneSeq = 0
  let pendingBefore = $state(null) // snapshot captured right before a mutation (read on frame 0!)

  function clearDwellTimer() {
    if (!dwellTimerId) return
    cancelTimer(dwellTimerId)
    dwellTimerId = 0
  }

  function disarmDwell() {
    clearDwellTimer()
    dwellPending = null
    if (hoverDwell) hoverDwell = null
  }

  function cancelDwellKey(key) {
    if (dwellPending?.key === key) {
      clearDwellTimer()
      dwellPending = null
    }
    if (hoverDwell?.key === key) hoverDwell = null
  }

  function cancelTabDwell(paneId) {
    const prefix = `tab:${paneId}:`
    if (dwellPending && typeof dwellPending.key === 'string' && dwellPending.key.indexOf(prefix) === 0) {
      clearDwellTimer()
      dwellPending = null
    }
    if (hoverDwell && typeof hoverDwell.key === 'string' && hoverDwell.key.indexOf(prefix) === 0) hoverDwell = null
  }

  function pointInStage(ev) {
    if (!stageNode) return null
    const r = getRect(stageNode)
    const p = pointOf(ev)
    return { x: p.x - r.x, y: p.y - r.y }
  }

  function armDwell(key, point, target) {
    if (!point) return
    if (dwellPending && withinDwellSlop(dwellPending, key, point)) return
    clearDwellTimer()
    if (hoverDwell?.key !== key) hoverDwell = null
    const entry = { key, anchorX: point.x, anchorY: point.y, ...target }
    dwellPending = entry
    let id = 0
    id = scheduleTimer(() => {
      if (dwellTimerId === id) dwellTimerId = 0
      if (dwellPending !== entry) return
      if (resizer.isAnyActive || dragState?.active) {
        dwellPending = null
        return
      }
      if (entry.kind === 'pane') {
        if (
          !onInsertPaneAtGutter ||
          !canInsertPaneAtGutter(config, entry.resizerId, stageSize, { gap, outerPadding, minPaneW, minPaneH })
        ) {
          dwellPending = null
          return
        }
      } else if (entry.kind === 'tab') {
        if (!onAddTab) {
          dwellPending = null
          return
        }
      }
      dwellPending = null
      hoverDwell = { ...entry }
    }, INSERT_DWELL_MS)
    dwellTimerId = id
  }

  function stopAllAnimations() {
    disarmDwell()
    if (reflowRaf) {
      cancelFrame(reflowRaf)
      reflowRaf = 0
    }
    dropGhost.cancel()
    pills.cancel()
    if (shakeRaf) {
      cancelFrame(shakeRaf)
      shakeRaf = 0
    }
    if (scrollRaf) {
      cancelFrame(scrollRaf)
      scrollRaf = 0
    }
    if (enterRaf) {
      cancelFrame(enterRaf)
      enterRaf = 0
    }
    if (closeRaf) {
      cancelFrame(closeRaf)
      closeRaf = 0
    }
    if (retireRaf) {
      cancelFrame(retireRaf)
      retireRaf = 0
    }
    chrome.cancel()
    reflowLastTs = 0
    livePaneSprings.clear()
    liveViewSprings.clear()
    clearTimers()
    reflowPanes = new Map()
    reflowViews = new Map()
    enteringPanes = new Set()
    retiringGhosts = []
    tabExitClones = []
    enteringTabs = new Map()
    tabSlideTrack.stop()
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

  // Any config mutation invalidates a hover-dwell target's geometry.
  $effect(() => {
    config
    untrack(() => disarmDwell())
  })

  // Immediately clear live animations when effectiveMotion drops below 'full'.
  // Untrack the body so reduced tab-local animations are not wiped on each config change.
  $effect(() => {
    const eff = effectiveMotion
    const sr = systemReduced
    if (eff !== 'full' || sr) {
      untrack(() => {
        stopAllAnimations()
        if (dragState?.active && dragState.hover?.ghostRect) {
          dropGhost.snap(dragState.hover.ghostRect, {
            kind: dragState.hover.kind,
            blocked: dragState.hover.blocked,
            external: false
          })
        }
        pills.snapAll()
      })
    }
  })

  function measureStage() {
    if (!stageNode) return
    const sz = getSize(stageNode)
    if (sz.width > 0 && sz.height > 0) {
      if (sz.width !== stageSize.width || sz.height !== stageSize.height) {
        const snapWidth = shouldSnapLayout({ prevWidth: stageSize.width, nextWidth: sz.width })
        stageSize = { width: sz.width, height: sz.height }
        disarmDwell()
        pills.suppressNextGlide()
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
      } else if (ev.key === 'Escape' && (hoverDwell || dwellPending)) {
        ev.preventDefault?.()
        disarmDwell()
      }
    })
    const offWheel = onWheelOver(node, () => disarmDwell())
    const offBlur = onWindowBlur(() => disarmDwell())
    return () => {
      if (stageNode === node) stageNode = null
      offMoved?.()
      offVp?.()
      offKey?.()
      offWheel?.()
      offBlur?.()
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

  // The drag chip sizes to its label, so measure it for occlusion.
  let dragChipNode = null
  let dragChipSize = $state({ width: 0, height: 0 })
  function attachDragChip(node) {
    dragChipNode = node
    const measure = () => {
      const r = getRect(node)
      if (r.width > 0 && r.height > 0 && (r.width !== dragChipSize.width || r.height !== dragChipSize.height))
        dragChipSize = { width: r.width, height: r.height }
    }
    measure()
    const offMoved = onMoved(node, measure)
    return () => {
      offMoved?.()
      if (dragChipNode === node) dragChipNode = null
    }
  }

  const tabViewportAttachers = new Map()
  function attachTabViewport(paneId) {
    let fn = tabViewportAttachers.get(paneId)
    if (!fn) {
      fn = (node) => {
        tabViewportNodes.set(paneId, node)
        const offWheel = onWheelOver(node, (ev) => handleTabWheel(paneId, ev))
        return () => {
          offWheel?.()
          if (tabViewportNodes.get(paneId) === node) tabViewportNodes.delete(paneId)
        }
      }
      tabViewportAttachers.set(paneId, fn)
    }
    return fn
  }

  // Overflowing strip: wheel scrolls the strip (Ladybird physics) and never switches tabs.
  // Fitting strip: preserve vertical-wheel tab switching.
  const tabWheelAt = new Map()
  function handleTabWheel(paneId, ev) {
    cancelTabDwell(paneId)
    const entry = overflowByPane.get(paneId)
    if (entry && wheelShouldHandle({ maxScroll: entry.maxScroll })) {
      const wheel = classifyWheel(ev)
      if (wheel.axis === 'none') return
      ev.preventDefault?.()
      if (wheel.kind === 'continuous' || effectiveMotion !== 'full') {
        if (scrollRaf) {
          cancelFrame(scrollRaf)
          scrollRaf = 0
        }
        const dest = retargetDestination({ current: entry.scrollX, pending: entry.scrollX, deltaPx: wheel.deltaPx, maxScroll: entry.maxScroll })
        tabWheelPending.set(paneId, dest)
        setPaneScroll(paneId, dest)
        return
      }
      const basePending = tabWheelPending.has(paneId) ? tabWheelPending.get(paneId) : entry.scrollX
      const nextPending = retargetDestination({ current: entry.scrollX, pending: basePending, deltaPx: wheel.deltaPx, maxScroll: entry.maxScroll })
      tabWheelPending.set(paneId, nextPending)
      animateWheelStrip(paneId, nextPending)
      return
    }
    const dy = ev.deltaY || 0
    if (Math.abs(dy) < 4 || !entry) return
    let pane = null
    for (let i = 0; i < solved.paneList.length; i++) {
      if (solved.paneList[i].id === paneId) {
        pane = solved.paneList[i]
        break
      }
    }
    if (!pane || pane.config.tabs.length <= 1) return
    ev.preventDefault?.()
    const now = nowMs()
    if (now - (tabWheelAt.get(paneId) ?? 0) < 95) return
    tabWheelAt.set(paneId, now)
    const next = Math.max(0, Math.min(pane.config.tabs.length - 1, pane.config.activeTabIndex + (dy > 0 ? 1 : -1)))
    if (next !== pane.config.activeTabIndex) activateTab(pane.config, next, 'pointer')
  }

  function animateWheelStrip(paneId, to) {
    const entry = overflowByPane.get(paneId)
    if (!entry) return
    const from = entry.scrollX
    if (Math.abs(to - from) < 0.5) {
      setPaneScroll(paneId, to)
      return
    }
    if (effectiveMotion !== 'full') {
      tabWheelPending.set(paneId, to)
      setPaneScroll(paneId, to)
      return
    }
    if (scrollRaf) {
      cancelFrame(scrollRaf)
      scrollRaf = 0
    }
    const dur = wheelDurationMs(to - from)
    const startedAt = nowMs()
    const step = () => {
      const sample = sampleWheelScroll({ from, to, elapsedMs: nowMs() - startedAt, durationMs: dur })
      setPaneScroll(paneId, sample.x)
      if (!sample.done) {
        scrollRaf = requestFrame(step)
      } else {
        scrollRaf = 0
        setPaneScroll(paneId, to)
      }
    }
    step()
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
  function attachTabLabel(paneId, tabId) {
    const key = paneId + ':' + tabId
    return (node) => {
      tabLabelNodes.set(key, node)
      return () => {
        if (tabLabelNodes.get(key) === node) tabLabelNodes.delete(key)
      }
    }
  }

  const mobileStage = $derived(stageSize.width < 640)
  function stackForMobile(node) {
    if (!node) return node
    if (Array.isArray(node.views)) {
      return { ...node, direction: 'vertical', views: node.views.map(stackForMobile) }
    }
    return node
  }
  const solved = $derived.by(() => {
    if (config?.root) ensureTabGroupIds(config.root)
    const layoutSize = {
      width: Math.max(0, stageSize.width - Math.max(0, rightInset)),
      height: stageSize.height,
    }
    const baseRoot = effectivePaneRoot(config, groupLayouts)
    const root = mobileStage ? stackForMobile(baseRoot) : baseRoot
    return computeLayoutRects(root, layoutSize, {
      gap,
      outerPadding,
      minPaneW: mobileStage ? Math.min(minPaneW, 120) : minPaneW,
      minPaneH: mobileStage ? Math.min(minPaneH, 80) : minPaneH,
      resizerHitSize,
    })
  })

  // Where a left/right gutter crosses a top/bottom gutter and 3+ panes meet,
  // one grab can resize both axes (omnidirectional resize).
  const junctions = $derived.by(() =>
    computeResizeJunctions(solved.resizers, solved.paneList, {
      tolerance: Math.max(gap / 2 + 1, 2)
    })
  )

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
          isActive: t === pane.config.activeTabIndex,
        })
      }
    }
    return { ids, ownerMap, totalTabs: ids.length }
  })

  // Flattened leaf views inside groups (any nesting depth) in stage coordinates.
  // Rendering these in the same keyed layer as outer views preserves m:1 across
  // Group boundaries (Svelte reuses the same ViewCard instance when the key moves).
  const nestedLeafViews = $derived.by(() => {
    const out = new Map()
    if (!config?.root) return out
    const groupOpts = {
      gap,
      outerPadding: 0,
      minPaneW: HORIZON_METRICS.groupMinW,
      minPaneH: HORIZON_METRICS.groupMinH,
      resizerHitSize,
    }
    const walkGroup = (groupId, rect, chain, outerPaneId, ancestorActive, visiting) => {
      const gcfg = groupLayouts[groupId]
      if (!gcfg?.root || visiting.has(groupId)) return
      visiting.add(groupId)
      const inner = computeLayoutRects(
        effectivePaneRoot(gcfg, groupLayouts),
        { width: Math.max(0, rect.w), height: Math.max(0, rect.h) },
        groupOpts,
      )
      for (let i = 0; i < inner.paneList.length; i++) {
        const gp = inner.paneList[i]
        const well = groupPaneContentRect(gp, groupId)
        const absRect = { x: rect.x + well.x, y: rect.y + well.y, w: well.w, h: well.h }
        const activeId = gp.config.tabs[gp.config.activeTabIndex]
        const chainNext = [...chain, { groupId, paneId: gp.id }]
        for (let t = 0; t < gp.config.tabs.length; t++) {
          const tabId = gp.config.tabs[t]
          const isActive = ancestorActive && tabId === activeId
          if (groupLayouts[tabId]) {
            walkGroup(tabId, absRect, chainNext, outerPaneId, isActive, visiting)
          } else {
            out.set(tabId, {
              viewId: tabId,
              rect: absRect,
              visible: isActive,
              focusChain: chainNext,
              outerPaneId,
              groupId,
              depth: chainNext.length,
              labelW: gp.w,
              labelH: gp.h,
              frameW: absRect.w,
              frameH: absRect.h,
            })
          }
        }
      }
      visiting.delete(groupId)
    }
    for (let i = 0; i < solved.paneList.length; i++) {
      const sp = solved.paneList[i]
      const activeId = sp.config.tabs[sp.config.activeTabIndex]
      for (let t = 0; t < sp.config.tabs.length; t++) {
        const tid = sp.config.tabs[t]
        if (!groupLayouts[tid]) continue
        walkGroup(tid, chrome.contentRect(sp), [], sp.id, tid === activeId, new Set())
      }
    }
    return out
  })

  const renderedViewIds = $derived.by(() => {
    const ids = [...viewOwnership.ids]
    for (const [vid] of nestedLeafViews) {
      if (!viewOwnership.ownerMap.has(vid)) ids.push(vid)
    }
    return ids
  })

  // Per-view opacity + nudge while tab content crossfades.
  const tabSlideViews = $derived.by(() => {
    const out = new Map()
    if (tabSlides.size === 0) return out
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const slide = tabSlides.get(pane.id)
      if (!slide) continue
      const activeId = pane.config.tabs[pane.config.activeTabIndex]
      const ok = activeId === slide.toViewId && pane.config.tabs.indexOf(slide.fromViewId) !== -1
      appendTabContentSlideViews(out, slide, ok)
    }
    return out
  })

  // Nested GroupContent instances report every outgoing slide by group. Leaf
  // hosts render in this Stage layer, so Stage moves and stacks those; nested
  // group hosts render inside their ancestor group host, so Stage must raise
  // that outer host when a nested group slides out toward an incoming leaf.
  let nestedSlideGroups = $state(new Map())
  function handleNestedSlides(groupId, slides) {
    const next = new Map(nestedSlideGroups)
    if (!slides || slides.size === 0) next.delete(groupId)
    else next.set(groupId, slides)
    nestedSlideGroups = next
  }
  const nestedLeafSlideViews = $derived.by(() => {
    const out = new Map()
    nestedSlideGroups.forEach((slides) => {
      slides.forEach((slide, viewId) => {
        if (groupLayouts[viewId]) return
        if (slide.dx != null) {
          out.set(viewId, slide)
          return
        }
        out.set(viewId, {
          dx: Math.round((slide.outgoingPx ?? 0) * 1000) / 1000,
          opacity: slide.outgoingOpacity ?? 1,
          outgoing: true
        })
      })
    })
    return out
  })
  // groupId -> top-level host view id that contains (and clips) that group.
  const nestedGroupHosts = $derived.by(() => {
    const out = new Map()
    const visit = (gid, host, seen) => {
      if (!gid || out.has(gid) || seen.has(gid)) return
      const gcfg = groupLayouts[gid]
      if (!gcfg?.root) return
      seen.add(gid)
      out.set(gid, host)
      const tabs = collectTabViewIds(gcfg)
      for (let i = 0; i < tabs.length; i++) {
        if (groupLayouts[tabs[i]]) visit(tabs[i], host, seen)
      }
    }
    for (const vid of viewOwnership.ids) {
      if (groupLayouts[vid]) visit(vid, vid, new Set())
    }
    return out
  })
  const raisedHostIds = $derived.by(() => {
    const out = new Set()
    nestedSlideGroups.forEach((slides, reporterGroupId) => {
      slides.forEach((entry, viewId) => {
        if (!groupLayouts[viewId]) return
        if (entry && entry.outgoing === false) return
        const host = nestedGroupHosts.get(reporterGroupId) ?? nestedGroupHosts.get(viewId)
        if (host) out.add(host)
      })
    })
    return out
  })

  // Outgoing slide hosts render on top of the incoming host inside the view layer.
  const orderedViewIds = $derived.by(() => {
    if (tabSlideViews.size === 0 && nestedLeafSlideViews.size === 0 && raisedHostIds.size === 0) return renderedViewIds
    const outgoing = new Set()
    for (const [vid, slide] of tabSlideViews) {
      if (slide.outgoing) outgoing.add(vid)
    }
    for (const [vid, slide] of nestedLeafSlideViews) {
      if (slide.outgoing) outgoing.add(vid)
    }
    for (const vid of raisedHostIds) outgoing.add(vid)
    if (outgoing.size === 0) return renderedViewIds
    return [
      ...renderedViewIds.filter((id) => !outgoing.has(id)),
      ...renderedViewIds.filter((id) => outgoing.has(id)),
    ]
  })

  function focusNestedLeaf(entry) {
    if (!entry) return
    focusedPaneId = entry.outerPaneId
    const next = { ...nestedFocusByGroup }
    let changed = false
    for (let i = 0; i < entry.focusChain.length; i++) {
      const { groupId, paneId } = entry.focusChain[i]
      if (next[groupId] !== paneId) {
        next[groupId] = paneId
        changed = true
      }
    }
    if (changed) nestedFocusByGroup = next
  }

  function setGroupFocus(groupId, paneId) {
    if (!groupId || !paneId || nestedFocusByGroup[groupId] === paneId) return
    nestedFocusByGroup = { ...nestedFocusByGroup, [groupId]: paneId }
  }

  // Active nested group panes in stage coordinates (deepest-first drop targets).
  const nestedPaneTargets = $derived.by(() => {
    const out = []
    const groupOpts = {
      gap,
      outerPadding: 0,
      minPaneW: HORIZON_METRICS.groupMinW,
      minPaneH: HORIZON_METRICS.groupMinH,
      resizerHitSize,
    }
    const walk = (groupId, rect, outerPaneId, chain, visiting) => {
      const gcfg = groupLayouts[groupId]
      if (!gcfg?.root || visiting.has(groupId)) return
      visiting.add(groupId)
      const inner = computeLayoutRects(
        effectivePaneRoot(gcfg, groupLayouts),
        { width: Math.max(0, rect.w), height: Math.max(0, rect.h) },
        groupOpts,
      )
      for (let j = 0; j < inner.paneList.length; j++) {
        const np = inner.paneList[j]
        const abs = { ...np, x: rect.x + np.x, y: rect.y + np.y, groupId, outerPaneId }
        const well = groupPaneContentRect(np, groupId)
        const absWell = { x: rect.x + well.x, y: rect.y + well.y, w: well.w, h: well.h }
        const activeId = np.config.tabs[np.config.activeTabIndex]
        const nextChain = [...chain, { groupId, paneId: np.id }]
        if (activeId && groupLayouts[activeId]) walk(activeId, absWell, outerPaneId, nextChain, visiting)
        out.push({ ...abs, focusChain: nextChain })
      }
      visiting.delete(groupId)
    }
    for (let i = 0; i < solved.paneList.length; i++) {
      const sp = solved.paneList[i]
      const activeId = sp.config.tabs[sp.config.activeTabIndex]
      if (!activeId || !groupLayouts[activeId]) continue
      walk(activeId, chrome.contentRect(sp), sp.id, [], new Set())
    }
    return out
  })

  const effectiveFocusedPaneId = $derived.by(() => {
    const list = solved.paneList
    if (focusedPaneId) {
      for (let i = 0; i < list.length; i++) if (list[i].id === focusedPaneId) return focusedPaneId
    }
    return list.length > 0 ? list[0].id : null
  })

  const menuPane = $derived.by(() => {
    if (!menuPaneId) return null
    for (let i = 0; i < solved.paneList.length; i++) {
      if (solved.paneList[i].id === menuPaneId) return solved.paneList[i]
    }
    return null
  })

  // Where the pane actions menu sits in stage coordinates, and how tall it is.
  function paneMenuMetrics(mp) {
    const menuRows =
      8 +
      (onUngroupTabs && mp.config.tabs.length > 1 ? 1 : 0) +
      (onUngroupTabs && mp.config.tabs.length === 1 ? 1 : 0) +
      (!isPinOverlay && onPinActiveTab ? 1 : 0) +
      (isPinOverlay && onUnpinActive ? 1 : 0) +
      (onNewGroupTab ? 1 : 0)
    const height = menuRows * 28 + 2 * 9 + 10
    const x = Math.max(4, Math.min(mp.x + mp.w - 7 - PANE_MENU_WIDTH, stageSize.width - PANE_MENU_WIDTH - 4))
    const tabH = chrome.tabbarHeight(mp)
    const y = Math.max(4, Math.min(mp.y + tabH + 11, stageSize.height - height - 4))
    return { x, y, width: PANE_MENU_WIDTH, height }
  }

  function bumpConfig() {
    config = { ...config }
  }

  function emitContextMenu(ev, info) {
    ev.preventDefault?.()
    ev.stopPropagation?.()
    onContextMenu?.({ ...info, scope: contextScope, x: ev.clientX ?? 0, y: ev.clientY ?? 0 })
  }

  function handleClosePaneClick(pane) {
    menuPaneId = null
    const ids = [...pane.config.tabs]
    const apply = () => {
      captureBefore('pointer')
      onClosePane?.(ids)
    }
    if (onRequestClosePane) onRequestClosePane(ids, apply)
    else apply()
  }

  function togglePaneMenu(paneId) {
    menuPaneId = menuPaneId === paneId ? null : paneId
  }

  function handleNewGroupTabClick(pane) {
    menuPaneId = null
    if (!onNewGroupTab) return
    pendingRevealPanes.add(pane.id)
    captureBefore('pointer')
    onNewGroupTab(pane.id)
  }

  function groupAnimatedSidebarDescriptor(pane, groupId, side) {
    const spec = sidebarSpecsForPane(pane, viewSidebars)
    const desc = side === 'left' ? spec.left : spec.right
    if (!desc || !spec.viewId) return null
    const entry = groupSidebarPresence.get(`${groupId}:${pane.id}:${side}`)
    if (entry) {
      if (entry.progress <= 0.001) return null
      return { ...entry.descriptor, progress: entry.progress }
    }
    const key = sidebarOpenKey(pane.id, spec.viewId, side, `group:${groupId}:`)
    const isOpen = groupSidebarOpen.has(key) ? Boolean(groupSidebarOpen.get(key)) : Boolean(desc.defaultOpen)
    return isOpen ? { ...desc, progress: 1 } : null
  }

  function groupPaneContentRect(pane, groupId) {
    const base = contentRectForPane(pane, chrome.contentOpts(pane))
    return sidebarLayout(
      base,
      {
        left: groupAnimatedSidebarDescriptor(pane, groupId, 'left'),
        right: groupAnimatedSidebarDescriptor(pane, groupId, 'right'),
      },
      gap,
    ).content
  }

  function handleGroupSidebarPresence(groupId, entries) {
    const next = new Map(groupSidebarPresence)
    const prefix = `${groupId}:`
    for (const key of [...next.keys()]) if (key.startsWith(prefix)) next.delete(key)
    if (entries) entries.forEach((entry, key) => next.set(`${prefix}${key}`, entry))
    groupSidebarPresence = next
  }

  $effect(() => {
    const panes = solved.paneList
    const durationMs = Number.isFinite(Number(motionCfg.tabGeometryMs)) ? Math.max(0, Number(motionCfg.tabGeometryMs)) : MOTION.tabGeometryMs
    const curveName = motionCfg.tabCurve
    const snap = effectiveMotion !== 'full' || systemReduced || durationMs <= 0
    // Track descriptor inputs without re-running on presence updates.
    viewToolbars
    viewSidebars
    toolbarHeight
    tabBarHeight
    untrack(() => chrome.reconcileBars(panes, { durationMs, curveName, snap }))
  })

  $effect(() => {
    const panes = solved.paneList
    const durationMs = Number.isFinite(Number(motionCfg.tabGeometryMs)) ? Math.max(0, Number(motionCfg.tabGeometryMs)) : MOTION.tabGeometryMs
    const curveName = motionCfg.tabCurve
    const snap = effectiveMotion !== 'full' || systemReduced || durationMs <= 0
    viewSidebars
    sidebarOpenState
    untrack(() => chrome.reconcileSidebars(panes, { durationMs, curveName, snap }))
  })

  // The L3 body card surface. Used by the resting pane well and by the
  // outgoing/incoming cards while a window-tab slide is in flight.
  function wellSurfaceClass(focused) {
    return `rounded-[var(--hl-radius-well)] border ${wellBorder} ${isGlass
      ? focused ? `bg-[${HL_GLASS.layer3}]` : `bg-[${HL_GLASS.layer3Dim}]`
      : focused ? 'bg-[var(--hl-layer3)]' : 'bg-[var(--hl-well-dim)]'}`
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
      const vpNode = tabViewportNodes.get(pane.id)
      const vpRect = vpNode ? getRect(vpNode) : null
      for (let t = 0; t < pane.config.tabs.length; t++) {
        const tid = pane.config.tabs[t]
        const tn = tabNodes.get(pane.id + ':' + tid)
        if (!tn) continue
        const tr = getRect(tn)
        out.set(tid, {
          paneId: pane.id,
          wasActive: t === pane.config.activeTabIndex,
          x: tr.x - (vpRect ? vpRect.x : stageRect.x),
          y: tr.y - (vpRect ? vpRect.y : stageRect.y),
          stageX: tr.x - stageRect.x,
          stageY: tr.y - stageRect.y,
          w: tr.width,
          h: tr.height,
          title: resolveViewTitle(viewTitles, tid),
        })
      }
    }
    return out
  }

  function measurePillRectForTabId(pane, tabId, scrollX = overflowByPane.get(pane.id)?.scrollX ?? 0) {
    if (!tabId) return null
    const entry = overflowByPane.get(pane.id)
    if (entry?.tabs?.length) {
      const tab = entry.tabs.find((t) => t.id === tabId)
      if (tab) {
        return {
          x: tab.left - scrollX,
          y: 0,
          w: tab.w,
          h: chrome.tabbarHeight(pane)
        }
      }
    }
    const stripNode = tabStripNodes.get(pane.id)
    const tn = tabNodes.get(pane.id + ':' + tabId)
    if (!stripNode || !tn) return null
    const sr = getRect(stripNode)
    const tr = getRect(tn)
    if (tr.width <= 0 || tr.height <= 0) return null
    return {
      x: tr.x - sr.x,
      y: 0,
      w: tr.width,
      h: chrome.tabbarHeight(pane)
    }
  }

  function paneMaxTabViewportW(pane) {
    const inset = isPaneGrouped(pane.config) ? HORIZON_METRICS.borderWidth + HORIZON_METRICS.panePadding : 0
    const barW = Math.max(0, pane.w - inset * 2)
    const minimal = pane.w < 250
    const compact = pane.w < 360
    // Reserve right-side action buttons (menu, pin, fullscreen, close) + add(+) + gaps.
    const reserved = (minimal ? 62 : compact ? 92 : 148) + (minimal ? 0 : chrome.tabbarHeight(pane) + HORIZON_METRICS.tabGap)
    return Math.max(40, barW - reserved)
  }

  function measureStageStripTargets(pane) {
    const tabH = chrome.tabbarHeight(pane)
    if (!(tabH > 0)) return null
    const st = computeTabStripLayout({
      tabs: pane.config.tabs,
      activeIndex: pane.config.activeTabIndex,
      collapseInactiveTabs,
      collapseAllTabs,
      collapseActiveTab: pane.w < 360 && collapseInactiveTabs,
      tabBarHeight: tabH,
      tabGap: HORIZON_METRICS.tabGap,
      resolveExpandedWidth: (tid) => {
        const ln = tabLabelNodes.get(pane.id + ':' + tid)
        const lw = ln ? getIntrinsicWidth(ln) : 0
        // border(2) + pl-[5px](5) + icon(12) + gap(6) + min(112, lw) + gap(6) + close(16) + pr-2(8) = 55 + lw
        return lw > 0 ? Math.min(112, Math.ceil(lw)) + 55 : estimateTabExpandedWidth(resolveViewTitle(viewTitles, tid), tabH)
      }
    })
    const prevScroll = overflowByPane.get(pane.id)?.scrollX ?? 0
    const maxVpW = paneMaxTabViewportW(pane)
    const maxScroll = Math.max(0, st.contentW - maxVpW)
    const scrollX = maxScroll <= 1 ? 0 : Math.max(0, Math.min(maxScroll, prevScroll))
    if (st.pill) st.pill.x -= scrollX
    return st
  }

  function measureActiveTabLocalRect(pane) {
    const maxVpW = paneMaxTabViewportW(pane)
    const live = measurePaneTabLayout(pane, tabViewportNodes, tabNodes, getRect, HORIZON_METRICS.tabGap, maxVpW)
    if (live) {
      const prevScroll = overflowByPane.get(pane.id)?.scrollX ?? 0
      const scrollX = live.maxScroll <= 1 ? 0 : Math.max(0, Math.min(live.maxScroll, prevScroll))
      const fromLive = activeTabPillRect(pane, { ...live, scrollX }, chrome.tabbarHeight(pane))
      if (fromLive) return fromLive
    }
    const entry = overflowByPane.get(pane.id)
    const fromLayout = activeTabPillRect(pane, entry, chrome.tabbarHeight(pane))
    if (fromLayout) return fromLayout
    const activeId = pane.config.tabs[pane.config.activeTabIndex]
    return measurePillRectForTabId(pane, activeId)
  }

  // ── Tab-strip overflow: measure, fade, counters, and scroll-into-view ──
  function refreshOverflow(revealIds) {
    if (!config?.root) return
    let next = overflowByPane
    const seen = new Set()
    const revealAnims = []
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const m = measurePaneTabLayout(pane, tabViewportNodes, tabNodes, getRect, HORIZON_METRICS.tabGap, paneMaxTabViewportW(pane))
      if (!m) continue
      seen.add(pane.id)
      const prev = overflowByPane.get(pane.id)
      let scrollX = prev ? prev.scrollX : 0
      scrollX = m.maxScroll <= 1 ? 0 : Math.max(0, Math.min(m.maxScroll, scrollX))
      if (revealIds && revealIds.has(pane.id)) {
        const target = computeRevealScroll(pane, m, scrollX)
        if (prev && Math.abs(target - scrollX) > 0.5) {
          // Reveal the new/active tab with a smooth gliding scroll instead of a jump.
          revealAnims.push([pane.id, target])
        } else {
          scrollX = target
        }
      }
      const c = overflowCountsFor(m.tabs, m.viewportW, scrollX)
      const same =
        prev &&
        Math.abs(prev.scrollX - scrollX) < 0.25 &&
        prev.leftCount === c.left &&
        prev.rightCount === c.right &&
        Math.abs(prev.viewportW - m.viewportW) < 0.25 &&
        Math.abs(prev.contentW - m.contentW) < 0.25 &&
        prev.tabs.length === m.tabs.length &&
        prev.tabs.every(
          (t, idx) =>
            t.id === m.tabs[idx].id &&
            Math.abs(t.left - m.tabs[idx].left) < 0.25 &&
            Math.abs(t.w - m.tabs[idx].w) < 0.25,
        )
      if (!same) {
        if (next === overflowByPane) next = new Map(overflowByPane)
        next.set(pane.id, {
          scrollX,
          leftCount: c.left,
          rightCount: c.right,
          viewportW: m.viewportW,
          contentW: m.contentW,
          maxScroll: m.maxScroll,
          tabs: m.tabs,
        })
      }
    }
    for (const id of [...overflowByPane.keys()]) {
      if (!seen.has(id)) {
        if (next === overflowByPane) next = new Map(overflowByPane)
        next.delete(id)
      }
    }
    if (next !== overflowByPane) overflowByPane = next
    for (const [paneId, target] of revealAnims) animatePaneScroll(paneId, target)
  }

  function syncPillForScroll(paneId, scrollX) {
    const entry = overflowByPane.get(paneId)
    if (!entry) return
    let pane = null
    for (let i = 0; i < solved.paneList.length; i++) {
      if (solved.paneList[i].id === paneId) {
        pane = solved.paneList[i]
        break
      }
    }
    if (!pane) return
    const at = entry.tabs[pane.config.activeTabIndex]
    const pill = pills.get(paneId)
    if (!at || !pill) return
    const nx = at.left - scrollX
    if (Math.abs(pill.x - nx) < 0.25 && Math.abs(pill.w - at.w) < 0.25) return
    pills.setSingle(paneId, { x: nx, y: 0, w: at.w, h: chrome.tabbarHeight(pane) })
  }

  function setPaneScroll(paneId, scrollX) {
    const entry = overflowByPane.get(paneId)
    if (!entry) return
    const clamped = Math.max(0, Math.min(entry.maxScroll, scrollX))
    const c = overflowCountsFor(entry.tabs, entry.viewportW, clamped)
    const next = new Map(overflowByPane)
    next.set(paneId, { ...entry, scrollX: clamped, leftCount: c.left, rightCount: c.right })
    overflowByPane = next
    syncPillForScroll(paneId, clamped)
  }

  function animatePaneScroll(paneId, targetX) {
    const entry = overflowByPane.get(paneId)
    if (!entry) return
    const from = entry.scrollX
    const to = Math.max(0, Math.min(entry.maxScroll, targetX))
    if (Math.abs(to - from) < 0.5) return
    tabWheelPending.set(paneId, to)
    if (scrollRaf) {
      cancelFrame(scrollRaf)
      scrollRaf = 0
    }
    const dur = effectiveMotion === 'full' ? 160 : 0
    const startedAt = nowMs()
    const step = () => {
      const raw = dur > 0 ? Math.min(1, (nowMs() - startedAt) / dur) : 1
      const x = from + (to - from) * easeTab(raw)
      setPaneScroll(paneId, x)
      if (raw < 1) {
        scrollRaf = requestFrame(step)
      } else {
        scrollRaf = 0
        setPaneScroll(paneId, to)
      }
    }
    step()
  }

  function snapshotState(cause) {
    const panes = new Map()
    const paneTitles = new Map()
    const views = new Map()
    const allTabs = new Set()
    for (let i = 0; i < solved.paneList.length; i++) {
      const p = solved.paneList[i]
      const liveP = livePaneSprings.get(p.id)
      panes.set(p.id, liveP ? { x: liveP.x, y: liveP.y, w: liveP.w, h: liveP.h } : { x: p.x, y: p.y, w: p.w, h: p.h })
      const activeId = p.config.tabs[p.config.activeTabIndex]
      paneTitles.set(p.id, activeId ? resolveViewTitle(viewTitles, activeId) : p.id)
      if (activeId) {
        const liveV = liveViewSprings.get(activeId)
        views.set(activeId, liveV ? { x: liveV.x, y: liveV.y, w: liveV.w, h: liveV.h } : chrome.contentRect(p))
      }
      for (let t = 0; t < p.config.tabs.length; t++) allTabs.add(p.config.tabs[t])
    }
    const activeKeys = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const p = solved.paneList[i]
      activeKeys.set(p.id, p.config.tabs[p.config.activeTabIndex] ?? null)
    }
    const scrollX = new Map()
    overflowByPane.forEach((entry, paneId) => {
      scrollX.set(paneId, entry.scrollX ?? 0)
    })
    return {
      cause,
      panes,
      paneTitles,
      views,
      allTabs,
      tabLefts: measureTabLefts(),
      tabRectsInStage: measureAllTabRectsInStage(),
      activeKeys,
      scrollX,
      overflowTabs: new Map([...overflowByPane.entries()].map(([id, e]) => [id, e.tabs]))
    }
  }

  const { captureBefore, activateTab, togglePaneFullscreenForView, handleSplitFromView } = createPaneActions({
    snapshot: (cause) => snapshotState(cause),
    setPendingBefore: (snap) => { pendingBefore = snap },
    getConfig: () => config,
    toggleMaximized: (cfg, viewId, mode) => toggleMaximizedView(cfg, viewId, mode),
    beforeFullscreen: (capture) => capture('pointer'),
    commitConfig: (next) => { config = next; bumpConfig() },
    onFocus: (paneConfig) => { focusedPaneId = paneConfig.id },
    getActiveIndex: (paneConfig) => paneConfig.activeTabIndex,
    haptic: (kind) => hapticTick(kind),
    beforeActivate: (paneConfig, idx, cause, capture) => {
      pendingRevealPanes.add(paneConfig.id)
      let pane = null
      for (let i = 0; i < solved.paneList.length; i++) {
        if (solved.paneList[i].id === paneConfig.id) {
          pane = solved.paneList[i]
          break
        }
      }
      startTabContentSlide(tabSlideTrack, pane, paneConfig.activeTabIndex, idx, tabMotion)
      // Keyboard tab switching is tab-local: use the same animated tab path as pointer.
      capture(cause === 'keyboard' ? 'pointer' : cause)
    },
    commitActiveTab: (paneConfig, idx) => {
      paneConfig.activeTabIndex = idx
      bumpConfig()
    },
    performSplit: (viewId, direction, capture) => {
      const owner = viewOwnership.ownerMap.get(viewId)
      if (owner) {
        const side =
          direction === 'right' ? 'right' : direction === 'left' ? 'left' : direction === 'up' ? 'top' : 'bottom'
        if (!canSplitRect(owner.pane, side, { gap, outerPadding, minPaneW, minPaneH })) {
          triggerPaneShake(owner.pane.id)
          return
        }
      }
      capture('pointer')
      const ok = onSplitPane?.(viewId, direction)
      if (ok === false && owner) {
        pendingBefore = null
        triggerPaneShake(owner.pane.id)
      }
    }
  })

  function focusedPaneConfig() {
    for (let i = 0; i < solved.paneList.length; i++) {
      if (solved.paneList[i].id === effectiveFocusedPaneId) return solved.paneList[i]
    }
    return null
  }

  function findPaneNodeById(node, id) {
    if (!node) return null
    if (Array.isArray(node.tabs)) return node.id === id ? node : null
    for (const child of node.views ?? []) {
      const found = findPaneNodeById(child, id)
      if (found) return found
    }
    return null
  }

  const { setFocusBand, tabFocusContext, applyContextTabIndex } = createStageFocusBand({
    getOuterPane: focusedPaneConfig,
    getGroupLayouts: () => groupLayouts,
    getNestedFocus: () => nestedFocusByGroup,
    findPaneNodeById,
    findFirstTabGroup,
    captureBefore,
    activateTab,
    onGroupConfigChange,
    setGroupFocus,
  })

  function focusedFullscreenTarget() {
    if (!config?.root) return null
    if (paneFullscreenActive(config)) {
      return { scope: 'outer', groupId: null, config, viewId: config.maximizedView }
    }
    const outerPane = focusedPaneConfig()
    if (!outerPane) return null
    let pane = outerPane.config
    let groupId = null
    let gcfg = null
    for (let depth = 0; depth < 12; depth++) {
      const viewId = pane.tabs[pane.activeTabIndex]
      if (!viewId) return null
      const nextCfg = groupLayouts[viewId]
      if (!nextCfg?.root) {
        return groupId
          ? { scope: 'group', groupId, config: gcfg, viewId }
          : { scope: 'outer', groupId: null, config, viewId }
      }
      if (paneFullscreenActive(nextCfg)) {
        return { scope: 'group', groupId: viewId, config: nextCfg, viewId: nextCfg.maximizedView }
      }
      const focusedId = nestedFocusByGroup[viewId]
      const nextPane =
        (focusedId && findPaneNodeById(nextCfg.root, focusedId)) || findFirstTabGroup(nextCfg.root)
      if (!nextPane) return null
      groupId = viewId
      gcfg = nextCfg
      pane = nextPane
    }
    return null
  }



  function toggleFocusedPaneFullscreen() {
    const target = focusedFullscreenTarget()
    if (!target?.viewId) return
    captureBefore('pointer')
    if (target.scope === 'group') {
      onGroupConfigChange?.(target.groupId, toggleMaximizedView(target.config, target.viewId, 'pane'))
    } else {
      config = toggleMaximizedView(config, target.viewId, 'pane')
      bumpConfig()
    }
  }

  function exitPaneFullscreen() {
    if (paneFullscreenActive(config)) {
      captureBefore('pointer')
      config = toggleMaximizedView(config, config.maximizedView, 'pane')
      bumpConfig()
      return true
    }
    const target = focusedFullscreenTarget()
    if (target?.scope === 'group' && paneFullscreenActive(target.config)) {
      captureBefore('pointer')
      onGroupConfigChange?.(
        target.groupId,
        toggleMaximizedView(target.config, target.config.maximizedView, 'pane')
      )
      return true
    }
    if (!config?.root) return false
    const seen = new Set()
    const pending = []
    const enqueueFrom = (cfg) => {
      if (!cfg?.root) return
      for (const id of collectTabViewIds(cfg)) {
        if (!groupLayouts[id] || seen.has(id)) continue
        seen.add(id)
        pending.push(id)
      }
    }
    enqueueFrom(config)
    while (pending.length > 0) {
      const gid = pending.pop()
      const gcfg = groupLayouts[gid]
      if (!gcfg?.root) continue
      if (paneFullscreenActive(gcfg)) {
        captureBefore('pointer')
        onGroupConfigChange?.(gid, toggleMaximizedView(gcfg, gcfg.maximizedView, 'pane'))
        return true
      }
      enqueueFrom(gcfg)
    }
    return false
  }

  const activateFlattenedSlot = (slot) => activateFlattenedSlotIn(slot, {
    nestedLeafViews: () => nestedLeafViews, nestedGroupHosts: () => nestedGroupHosts, viewOwnership: () => viewOwnership,
    groupLayouts: () => groupLayouts, cloneConfig, findPaneById, activateTab, focusNestedLeaf,
    onGroupConfigChange, onFocusView, setFocusedPaneId: (id) => { focusedPaneId = id },
  })
  const activateFlattenedEdge = (edge) => activateFlattenedSlot(flattenedEdgeSlot(config, groupLayouts, edge))

  function switchFocusedTab(delta) {
    const ctx = tabFocusContext()
    if (!ctx || !config?.root) return
    const next = nextFlattenedSlot(config, groupLayouts, ctx, delta)
    if (next) { activateFlattenedSlot(next); return }
    if (onWorkspaceCycle) onWorkspaceCycle(delta)
    else activateFlattenedEdge(delta > 0 ? 'first' : 'last')
  }

  function orderedPanesForContext(ctx) {
    if (ctx.scope === 'group' && ctx.groupId) {
      return nestedPaneTargets
        .filter((p) => p.groupId === ctx.groupId)
        .slice()
        .sort((a, b) => a.x - b.x || a.y - b.y)
    }
    return solved.paneList.slice().sort((a, b) => a.x - b.x || a.y - b.y)
  }

  function moveTabAcrossAdjacentPane(ctx, delta) {
    const tabId = ctx.paneConfig.tabs[ctx.paneConfig.activeTabIndex]
    if (!tabId) return false
    const panes = orderedPanesForContext(ctx)
    const paneIdx = panes.findIndex((p) => p.id === ctx.paneId)
    if (paneIdx < 0) return false
    const neighborIdx = paneIdx + (delta > 0 ? 1 : -1)
    if (neighborIdx < 0 || neighborIdx >= panes.length) return false
    const destPane = panes[neighborIdx]
    const insertAt = delta > 0 ? 0 : destPane.config.tabs.length

    captureBefore('pointer')

    if (ctx.scope === 'group' && ctx.groupId) {
      const gcfg = groupLayouts[ctx.groupId]
      if (!gcfg?.root) return false
      const nextG = cloneConfig(gcfg)
      const src = findPaneById(nextG.root, ctx.paneId)
      const dst = findPaneById(nextG.root, destPane.id)
      if (!src || !dst) return false
      const si = src.tabs.indexOf(tabId)
      if (si === -1) return false
      src.tabs.splice(si, 1)
      if (src.activeTabIndex >= src.tabs.length) {
        src.activeTabIndex = Math.max(0, src.tabs.length - 1)
      }
      const at = Math.max(0, Math.min(insertAt, dst.tabs.length))
      dst.tabs.splice(at, 0, tabId)
      dst.activeTabIndex = at
      if (dst.tabs.length > 1 && dst.grouped === false) delete dst.grouped
      if (src.tabs.length > 1 && src.grouped === false) delete src.grouped
      ensureTabGroupIds(nextG.root, gcfg.root)
      onGroupConfigChange?.(ctx.groupId, nextG)
      setGroupFocus(ctx.groupId, destPane.id)
      return true
    }

    if (!config?.root) return false
    const prevRoot = config.root
    const next = cloneConfig(config)
    const src = findPaneById(next.root, ctx.paneId)
    const dst = findPaneById(next.root, destPane.id)
    if (!src || !dst) return false
    const si = src.tabs.indexOf(tabId)
    if (si === -1) return false
    src.tabs.splice(si, 1)
    if (src.activeTabIndex >= src.tabs.length) {
      src.activeTabIndex = Math.max(0, src.tabs.length - 1)
    }
    const at = Math.max(0, Math.min(insertAt, dst.tabs.length))
    dst.tabs.splice(at, 0, tabId)
    dst.activeTabIndex = at
    if (dst.tabs.length > 1 && dst.grouped === false) delete dst.grouped
    if (src.tabs.length > 1 && src.grouped === false) delete src.grouped
    ensureTabGroupIds(next.root, prevRoot)
    config = next
    bumpConfig()
    focusedPaneId = destPane.id
    pendingRevealPanes.add(destPane.id)
    return true
  }

  function moveFocusedTab(delta) {
    const ctx = tabFocusContext()
    if (!ctx) return
    const tabs = ctx.paneConfig.tabs
    const len = tabs.length
    if (len < 1) return
    const idx = ctx.paneConfig.activeTabIndex
    const next = idx + delta
    const neighborId = next >= 0 && next < len ? tabs[next] : null
    const activeId = tabs[idx]
    const neighborIsLeaf = neighborId && !groupLayouts[neighborId]
    const activeIsLeaf = activeId && !groupLayouts[activeId]
    if (len >= 2 && next >= 0 && next < len && neighborIsLeaf && activeIsLeaf) {
      if (ctx.scope === 'group' && ctx.groupId) {
        const gcfg = groupLayouts[ctx.groupId]
        if (!gcfg?.root) return
        captureBefore('pointer')
        const nextG = cloneConfig(gcfg)
        const pane = findPaneById(nextG.root, ctx.paneId)
        if (!pane) return
        const tmp = pane.tabs[idx]
        pane.tabs[idx] = pane.tabs[next]
        pane.tabs[next] = tmp
        pane.activeTabIndex = next
        onGroupConfigChange?.(ctx.groupId, nextG)
        setGroupFocus(ctx.groupId, ctx.paneId)
        return
      }
      const pane = focusedPaneConfig()
      if (!pane || pane.id !== ctx.paneId) return
      pendingRevealPanes.add(pane.id)
      captureBefore('pointer')
      const tmp = tabs[idx]
      tabs[idx] = tabs[next]
      tabs[next] = tmp
      pane.config.activeTabIndex = next
      focusedPaneId = pane.id
      bumpConfig()
      return
    }
    if (applyFlattenedTabMove(ctx, delta)) return
    if (moveTabAcrossAdjacentPane(ctx, delta)) return
    onMoveTabAcrossWorkspace?.(delta)
  }

  function applyFlattenedTabMove(ctx, delta) {
    if (!config?.root) return false
    const result = moveTabInFlattenedOrder(config, groupLayouts, ctx, delta)
    if (!result) return false
    captureBefore('pointer')
    if (result.groupLayouts) {
      for (const gid of Object.keys(result.groupLayouts)) {
        if (groupLayouts[gid] !== result.groupLayouts[gid]) {
          onGroupConfigChange?.(gid, result.groupLayouts[gid])
        }
      }
    }
    const prevRoot = config.root
    config = result.config
    ensureTabGroupIds(config.root, prevRoot)
    bumpConfig()
    const f = result.focus
    if (f.scope === 'group' && f.groupId) {
      setGroupFocus(f.groupId, f.paneId)
    } else {
      focusedPaneId = f.paneId
      pendingRevealPanes.add(f.paneId)
    }
    return true
  }

  function activateViewById(viewId) {
    const owner = viewOwnership.ownerMap.get(viewId)
    if (!owner) return
    focusedPaneId = owner.pane.id
    if (owner.isActive) return
    activateTab(owner.pane.config, owner.tabIndex, 'pointer')
  }

  function activatePaneDirection(direction) {
    const list = solved.paneList
    if (list.length < 2) return
    const current = list.find((p) => p.id === effectiveFocusedPaneId) ?? list[0]
    const ccx = current.x + current.w / 2
    const ccy = current.y + current.h / 2
    let best = null
    let bestScore = Infinity
    for (let i = 0; i < list.length; i++) {
      const p = list[i]
      if (p.id === current.id) continue
      const cx = p.x + p.w / 2
      const cy = p.y + p.h / 2
      const dx = cx - ccx
      const dy = cy - ccy
      let primary = 0
      let perp = 0
      if (direction === 'left') {
        if (dx >= -1) continue
        primary = -dx
        perp = Math.abs(dy)
      } else if (direction === 'right') {
        if (dx <= 1) continue
        primary = dx
        perp = Math.abs(dy)
      } else if (direction === 'up') {
        if (dy >= -1) continue
        primary = -dy
        perp = Math.abs(dx)
      } else if (direction === 'down') {
        if (dy <= 1) continue
        primary = dy
        perp = Math.abs(dx)
      } else {
        return
      }
      const score = primary + perp * 2
      if (score < bestScore) {
        bestScore = score
        best = p
      }
    }
    if (!best) return
    focusedPaneId = best.id
    hapticTick('detent')
    pendingRevealPanes.add(best.id)
  }

  function closeFocusedTab() {
    const ctx = tabFocusContext()
    if (!ctx) return
    const tabId = ctx.paneConfig.tabs[ctx.paneConfig.activeTabIndex]
    if (!tabId) return
    handleCloseTabClick(tabId, 'keyboard')
  }

  function hostReloadItem() {
    let item = stageNode?.item ?? null
    while (item) {
      if (typeof item.requestHostReload === 'function') return item
      item = item.parent ?? null
    }
    return null
  }

  // Expose mutation hook so App.svelte toolbar buttons trigger reflow & ghosts cleanly.
  $effect(() => {
    onStageReady?.({
      captureBefore,
      triggerShake: (paneId) => triggerPaneShake(paneId),
      getFocusedPaneId: () => effectiveFocusedPaneId,
      getFocusedGroupingPane: () => {
        const outerId = effectiveFocusedPaneId
        let pane = null
        for (let i = 0; i < solved.paneList.length; i++) {
          if (solved.paneList[i].id === outerId) pane = solved.paneList[i]
        }
        if (!pane) return null
        let groupId = null
        for (let depth = 0; depth < 12; depth++) {
          const viewId = pane.config.tabs[pane.config.activeTabIndex]
          if (!viewId || !groupLayouts[viewId]) break
          groupId = viewId
          const nestedId = nestedFocusByGroup[groupId]
          let nested = null
          for (let i = 0; i < nestedPaneTargets.length; i++) {
            const cand = nestedPaneTargets[i]
            if (cand.groupId === groupId && (!nestedId || cand.id === nestedId)) {
              nested = cand
              if (nestedId && cand.id === nestedId) break
            }
          }
          if (!nested) break
          pane = nested
        }
        return { paneId: pane.id, groupId, w: pane.w, h: pane.h }
      },
      getPaneRect: (paneId) => {
        if (!paneId || !stageNode) return null
        const sr = getRect(stageNode)
        for (let i = 0; i < solved.paneList.length; i++) {
          const p = solved.paneList[i]
          if (p.id === paneId) return { x: sr.x + p.x, y: sr.y + p.y, w: p.w, h: p.h }
        }
        for (let i = 0; i < nestedPaneTargets.length; i++) {
          const p = nestedPaneTargets[i]
          if (p.id === paneId) return { x: sr.x + p.x, y: sr.y + p.y, w: p.w, h: p.h }
        }
        return null
      },
      getViewRect: (viewId) => {
        if (!viewId || !stageNode) return null
        const sr = getRect(stageNode)
        const nested = nestedLeafViews.get(viewId)
        if (nested) return { x: sr.x + nested.rect.x, y: sr.y + nested.rect.y, w: nested.rect.w, h: nested.rect.h }
        const owner = viewOwnership.ownerMap.get(viewId)
        if (owner) return { x: sr.x + owner.pane.x, y: sr.y + owner.pane.y, w: owner.pane.w, h: owner.pane.h }
        return null
      },
      canReloadHost: () => Boolean(hostReloadItem()),
      reloadHost: () => {
        const item = hostReloadItem()
        if (!item) return false
        onBeforeReload?.()
        item.requestHostReload()
        return true
      },
      switchFocusedTab,
      moveFocusedTab,
      activateFlattenedEdge,
      activatePaneDirection,
      closeFocusedTab,
      togglePaneFullscreen: toggleFocusedPaneFullscreen,
      toggleViewFullscreen: () => {
        const ctx = tabFocusContext()
        const viewId = ctx?.paneConfig?.tabs?.[ctx.paneConfig.activeTabIndex]
        if (!viewId || !config?.root) return
        captureBefore('keyboard')
        if (ctx.scope === 'group' && ctx.groupId) {
          const gcfg = groupLayouts[ctx.groupId]
          if (!gcfg) return
          onGroupConfigChange?.(ctx.groupId, toggleMaximizedView(gcfg, viewId, 'tab'))
        } else {
          config = toggleMaximizedView(config, viewId, 'tab')
          bumpConfig()
        }
      },
      closeFocusedPane: () => {
        const ctx = tabFocusContext()
        if (!ctx?.paneConfig?.tabs?.length) return
        const ids = [...ctx.paneConfig.tabs]
        if (onRequestClosePane) onRequestClosePane(ids, () => onClosePane?.(ids))
        else onClosePane?.(ids)
      },
      exitPaneFullscreen,
      activateView: activateViewById,
      getTabFocusContext: () => tabFocusContext(),
      addFocusedTab: () => {
        const ctx = tabFocusContext()
        if (!ctx) return
        disarmDwell()
        menuPaneId = null
        pendingRevealPanes.add(ctx.paneId)
        focusedPaneId = ctx.paneId
        captureBefore('keyboard')
        const insertAt = ctx.paneConfig.activeTabIndex + 1
        if (ctx.scope === 'group' && ctx.groupId) {
          onAddGroupTab?.(ctx.groupId, ctx.paneId, insertAt)
          return
        }
        const pane = focusedPaneConfig()
        if (pane) onAddTab?.(pane.config, insertAt)
      },
      animateNewTab: (paneId, fromIdx, toIdx) => {
        for (let i = 0; i < solved.paneList.length; i++) {
          if (solved.paneList[i].id === paneId) {
            startTabContentSlide(tabSlideTrack, solved.paneList[i], fromIdx, toIdx, tabMotion)
            return
          }
        }
      },
      externalDragMove,
      externalDragEnd,
      externalDragCancel,
      runAnimated: (fn, cause = 'pointer') => {
        captureBefore(cause)
        fn?.()
      },
    })
  })

  // Keep the app informed of the focused view (navigator single-selection).
  $effect(() => {
    const pane = focusedPaneConfig()
    const vid = pane ? (pane.config.tabs[pane.config.activeTabIndex] ?? null) : null
    if (vid) onFocusView?.(vid)
  })

  // Report the stage-space content well of every visible view so a host can place native pages.
  let lastContentRectsJson = ''
  $effect(() => {
    if (!onContentRects) return
    const rects = []
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const activeId = pane.config.tabs[pane.config.activeTabIndex]
      if (!activeId || groupLayouts[activeId]) continue
      const r = chrome.contentRect(pane)
      rects.push({ viewId: activeId, paneId: pane.id, x: r.x, y: r.y, width: r.w, height: r.h })
    }
    for (const [vid, nested] of nestedLeafViews) {
      if (!nested.visible) continue
      rects.push({
        viewId: vid,
        paneId: nested.outerPaneId,
        x: nested.rect.x,
        y: nested.rect.y,
        width: nested.rect.w,
        height: nested.rect.h,
      })
    }
    const json = JSON.stringify(rects)
    if (json === lastContentRectsJson) return
    lastContentRectsJson = json
    onContentRects(rects)
  })

  // Report overlays that float over native pages, in stage coordinates, so a host can cut the page layers out
  // beneath them and let the stage's chrome show through.
  let lastOccluderRectsJson = ''
  $effect(() => {
    if (!onOccluderRects) return
    const rects = []
    const add = (r) => {
      if (!r) return
      const x = Number(r.x)
      const y = Number(r.y)
      const width = Number(r.width ?? r.w)
      const height = Number(r.height ?? r.h)
      if (!Number.isFinite(x) || !Number.isFinite(y) || !(width > 0) || !(height > 0)) return
      rects.push({ x, y, width, height })
    }
    const mu = menuPane
    if (mu) add(paneMenuMetrics(mu))
    if (groupGhost) add(groupGhost)
    if (dragState && dragState.active) {
      if (dragState.hover && dropGhost.pos) add(dropGhost.pos)
      if (dragChipSize.width > 0 && dragChipSize.height > 0) {
        add({
          x: dragState.px - dragState.grabOffsetX,
          y: dragState.py - dragState.grabOffsetY,
          width: dragChipSize.width,
          height: dragChipSize.height,
        })
      }
    }
    if (externalDrag && externalDrag.active && externalDrag.hover && externalDrag.hover.ghostRect) {
      add(externalDrag.hover.ghostRect)
    }
    for (let i = 0; i < tabExitClones.length; i++) {
      const c = tabExitClones[i]
      add({ x: c.stageX, y: c.stageY, width: c.w, height: c.h })
    }
    const json = JSON.stringify(rects)
    if (json === lastOccluderRectsJson) return
    lastOccluderRectsJson = json
    onOccluderRects(rects)
  })

  // ── Interruptible spring reflow (`panesMove`) + split-seam entrance (`panesIn`) ──
  function syncReflowBoxesFromSprings() {
    const nextPanes = new Map()
    const nextViews = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const pst = livePaneSprings.get(pane.id)
      if (pst) {
        const box = computeClippedReflowBox(pst, pane, 0)
        if (box.active) nextPanes.set(pane.id, box)
      }
      const activeId = pane.config.tabs[pane.config.activeTabIndex]
      if (!activeId) continue
      const vst = liveViewSprings.get(activeId)
      if (vst) {
        const vBox = computeClippedReflowBox(vst, chrome.contentRect(pane), 0)
        if (vBox.active) nextViews.set(activeId, vBox)
      }
    }
    reflowPanes = nextPanes
    reflowViews = nextViews
  }

  function startReflowAnimation(before, cause) {
    const moveSpec = resolveAnimationLeaf('panesMove', effectiveMotion, cause)
    const inSpec = resolveAnimationLeaf('panesIn', effectiveMotion, cause)

    if (!moveSpec.enabled && !inSpec.enabled) {
      if (reflowRaf) {
        cancelFrame(reflowRaf)
        reflowRaf = 0
      }
      reflowLastTs = 0
      livePaneSprings.clear()
      liveViewSprings.clear()
      reflowPanes = new Map()
      reflowViews = new Map()
      enteringPanes = new Set()
      return
    }

    const activePaneIds = new Set()
    const activeViewIds = new Set()
    const newlyEnteredPanes = []

    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      activePaneIds.add(pane.id)
      const prevPane = before.panes.get(pane.id)
      if (prevPane) {
        if (moveSpec.enabled && !livePaneSprings.has(pane.id)) {
          livePaneSprings.set(pane.id, createSpringRectState(prevPane))
        } else if (!moveSpec.enabled) {
          livePaneSprings.delete(pane.id)
        }
      } else if (inSpec.enabled && before.panes.size > 0) {
        const side = inferPaneEntrySide(pane, before.panes)
        const entryFrom = computePaneEntryFromRect(pane, side, inSpec.minRatio)
        livePaneSprings.set(pane.id, createSpringRectState(entryFrom))
        if (inSpec.style === 'slidefade') newlyEnteredPanes.push(pane.id)
      }

      const activeId = pane.config.tabs[pane.config.activeTabIndex]
      if (!activeId) continue
      activeViewIds.add(activeId)
      const prevView = before.views.get(activeId)
      if (prevView) {
        if (moveSpec.enabled && !liveViewSprings.has(activeId)) {
          liveViewSprings.set(activeId, createSpringRectState(prevView))
        } else if (!moveSpec.enabled) {
          liveViewSprings.delete(activeId)
        }
      } else if (!prevPane && inSpec.enabled && before.panes.size > 0) {
        const side = inferPaneEntrySide(pane, before.panes)
        const toView = chrome.contentRect(pane)
        const viewFrom = computePaneEntryFromRect(toView, side, inSpec.minRatio)
        liveViewSprings.set(activeId, createSpringRectState(viewFrom))
      }
    }

    for (const id of [...livePaneSprings.keys()]) {
      if (!activePaneIds.has(id)) livePaneSprings.delete(id)
    }
    for (const id of [...liveViewSprings.keys()]) {
      if (!activeViewIds.has(id)) liveViewSprings.delete(id)
    }

    if (newlyEnteredPanes.length > 0) {
      const prevEnt = untrack(() => enteringPanes)
      const nextEnt = new Set(prevEnt)
      for (let i = 0; i < newlyEnteredPanes.length; i++) nextEnt.add(newlyEnteredPanes[i])
      enteringPanes = nextEnt
      scheduleTimer(() => {
        const curEnt = untrack(() => enteringPanes)
        const cleared = new Set(curEnt)
        for (let i = 0; i < newlyEnteredPanes.length; i++) cleared.delete(newlyEnteredPanes[i])
        enteringPanes = cleared
      }, 20)
    }

    // Apply frame-0 clipped boxes synchronously so Qt never flashes unclipped on frame 0.
    syncReflowBoxesFromSprings()
    if (livePaneSprings.size === 0 && liveViewSprings.size === 0) return

    const springParams = springParamsForCurve(moveSpec.enabled ? moveSpec.curve : inSpec.curve)
    const step = () => {
      const now = nowMs()
      const dt = reflowLastTs > 0 ? (now - reflowLastTs) / 1000 : 0.016
      reflowLastTs = now

      for (let i = 0; i < solved.paneList.length; i++) {
        const pane = solved.paneList[i]
        const pst = livePaneSprings.get(pane.id)
        if (pst) {
          const res = stepSpringRect(pst, pane, dt, springParams)
          if (res.settled) livePaneSprings.delete(pane.id)
          else livePaneSprings.set(pane.id, res.state)
        }
        const activeId = pane.config.tabs[pane.config.activeTabIndex]
        if (!activeId) continue
        const vst = liveViewSprings.get(activeId)
        if (vst) {
          const vRes = stepSpringRect(vst, chrome.contentRect(pane), dt, springParams)
          if (vRes.settled) liveViewSprings.delete(activeId)
          else liveViewSprings.set(activeId, vRes.state)
        }
      }

      syncReflowBoxesFromSprings()
      if (livePaneSprings.size === 0 && liveViewSprings.size === 0) {
        reflowPanes = new Map()
        reflowViews = new Map()
        reflowRaf = 0
        reflowLastTs = 0
        return
      }
      reflowRaf = requestFrame(step)
    }

    if (!reflowRaf) {
      reflowLastTs = nowMs()
      reflowRaf = requestFrame(step)
    }
  }

  // ── Retiring pane fade-out ghosts (150ms Out Expo, Layer 0) ──
  function stepRetiringGhosts() {
    retireRaf = 0
    if (retiringGhosts.length === 0) return
    const now = nowMs()
    let animating = false
    const next = retiringGhosts.map((g) => {
      if (g.eased >= 1) return g
      const frame = retireFrame(now - g.startedAt, g.durationMs, g.curveName)
      if (!frame.done) animating = true
      return { ...g, eased: frame.eased }
    })
    retiringGhosts = next
    if (animating) retireRaf = requestFrame(stepRetiringGhosts)
  }

  function spawnRetiringGhosts(beforePanes, beforeTitles, nextPaneList, cause) {
    // Reduced/instant structural reflow is off; do not spawn retiring ghosts.
    if (structuralSnap) return
    const nextIds = new Set()
    for (let i = 0; i < nextPaneList.length; i++) nextIds.add(nextPaneList[i].id)
    const now = nowMs()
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
        startedAt: now,
        durationMs: RETIRE_DURATION_MS,
        curveName: 'outExpo',
        eased: 0,
      })
    })
    if (spawned.length === 0) return
    retiringGhosts = [...retiringGhosts, ...spawned]
    const keys = new Set(spawned.map((g) => g.key))
    scheduleTimer(() => {
      retiringGhosts = retiringGhosts.filter((g) => !keys.has(g.key))
    }, RETIRE_DURATION_MS + RETIRE_CLEANUP_GRACE_MS)
    if (!retireRaf) retireRaf = requestFrame(stepRetiringGhosts)
  }

  // ── Closing tab exit clones (closeMs = round(tabDurMs * 0.8), Layer 4) ──
  function stepTabExitClones() {
    closeRaf = 0
    if (tabExitClones.length === 0) return
    const now = nowMs()
    let animating = false
    const next = tabExitClones.map((c) => {
      if (c.eased >= 1) return c
      const frame = tabCloseFrame(now - c.startedAt, c.durationMs, c.curveName)
      if (!frame.done) animating = true
      return { ...c, eased: frame.eased }
    })
    tabExitClones = next
    if (animating) closeRaf = requestFrame(stepTabExitClones)
  }

  function spawnTabExitClones(before, nextAllTabs, cause) {
    if (cause !== 'pointer' || structuralSnap || tabMotion.snap) return
    const durationMs = tabMotion.closeMs
    if (durationMs <= 0) return
    const now = nowMs()
    const spawned = []
    before.tabRectsInStage.forEach((info, tabId) => {
      if (nextAllTabs.has(tabId)) return
      if (info.w <= 0 || info.h <= 0) return
      spawned.push({
        key: `${tabId}-${++cloneSeq}`,
        tabId,
        paneId: info.paneId,
        x: info.x,
        y: info.y,
        stageX: info.stageX,
        stageY: info.stageY,
        w: info.w,
        h: info.h,
        title: info.title,
        wasActive: info.wasActive,
        startedAt: now,
        durationMs,
        curveName: tabMotion.curveName,
        eased: 0,
      })
    })
    if (spawned.length === 0) return
    tabExitClones = [...tabExitClones, ...spawned]
    const keys = new Set(spawned.map((c) => c.key))
    scheduleTimer(() => {
      tabExitClones = tabExitClones.filter((c) => !keys.has(c.key))
    }, durationMs + TAB_CLOSE_CLEANUP_GRACE_MS)
    if (!closeRaf) closeRaf = requestFrame(stepTabExitClones)
  }

  // ── Entering tab animation (tabDurMs Snappy) ──
  function stepEnteringTabs() {
    enterRaf = 0
    if (enteringTabs.size === 0) return
    const now = nowMs()
    const next = new Map()
    let animating = false
    enteringTabs.forEach((entry, tid) => {
      const frame = tabEnterFrame(now - entry.startedAt, entry.durationMs, entry.curveName)
      if (frame.done) return
      animating = true
      next.set(tid, { ...entry, eased: frame.eased })
    })
    enteringTabs = next
    if (animating) enterRaf = requestFrame(stepEnteringTabs)
  }

  function markEnteringTabs(beforeAllTabs, nextAllTabs, cause) {
    if (structuralSnap || tabMotion.snap) return
    const added = []
    nextAllTabs.forEach((tid) => {
      if (!beforeAllTabs.has(tid)) added.push(tid)
    })
    if (added.length === 0) return
    const now = nowMs()
    const next = new Map(enteringTabs)
    for (let i = 0; i < added.length; i++) {
      next.set(added[i], {
        startedAt: now,
        durationMs: tabMotion.durationMs,
        curveName: tabMotion.curveName,
        eased: 0,
      })
    }
    enteringTabs = next
    if (!enterRaf) enterRaf = requestFrame(stepEnteringTabs)
  }

  // ── Blocked min-size split red-border shake (280ms translate + 360ms ring) ──
  function triggerPaneShake(paneId) {
    if (shakeRaf) {
      cancelFrame(shakeRaf)
      shakeRaf = 0
    }
    const token = {}
    shakeState = { paneId, dx: 0, token }
    scheduleTimer(() => {
      if (shakeState?.paneId === paneId && shakeState?.token === token) shakeState = null
    }, SHAKE_RING_MS)
    if (effectiveMotion !== 'full') {
      // Reduced/instant: brief red ring flash with zero displacement.
      return
    }
    const startedAt = nowMs()
    const step = () => {
      const elapsed = nowMs() - startedAt
      if (elapsed >= SHAKE_TRANSLATE_MS) {
        shakeState = { paneId, dx: 0, token }
        shakeRaf = 0
        return
      }
      const raw = elapsed / SHAKE_TRANSLATE_MS
      shakeState = { paneId, dx: computeShakeOffset(raw, SHAKE_AMPLITUDE_PX), token }
      shakeRaf = requestFrame(step)
    }
    shakeRaf = requestFrame(step)
  }

  function updateGhostTarget(target, meta = null) {
    dropGhost.update(target, meta)
  }

  // Frame-0 synchronous fallback from `pendingBefore` so newly mounted/moved panes
  // never flash at their final unclipped rect between microtasks in Qt or Web.
  function resolvePaneClipBox(pane) {
    const active = reflowPanes.get(pane.id)
    if (active) return active
    if (!pendingBefore) return null
    const prev = pendingBefore.panes.get(pane.id)
    if (prev) {
      const moveSpec = resolveAnimationLeaf('panesMove', effectiveMotion, pendingBefore.cause)
      if (!moveSpec.enabled) return null
      const box = computeClippedReflowBox(prev, pane, 0)
      return box.active ? box : null
    }
    if (pendingBefore.panes.size > 0) {
      const inSpec = resolveAnimationLeaf('panesIn', effectiveMotion, pendingBefore.cause)
      if (!inSpec.enabled) return null
      const side = inferPaneEntrySide(pane, pendingBefore.panes)
      const entryFrom = computePaneEntryFromRect(pane, side, inSpec.minRatio)
      const box = computeClippedReflowBox(entryFrom, pane, 0)
      return box.active ? box : null
    }
    return null
  }

  function resolveViewClipBox(viewId, owner, toRect) {
    if (!owner || !owner.isActive) return null
    const active = reflowViews.get(viewId)
    if (active) return active
    if (!pendingBefore) return null
    const prevV = pendingBefore.views.get(viewId)
    if (prevV) {
      const moveSpec = resolveAnimationLeaf('panesMove', effectiveMotion, pendingBefore.cause)
      if (!moveSpec.enabled) return null
      const box = computeClippedReflowBox(prevV, toRect, 0)
      return box.active ? box : null
    }
    if (!pendingBefore.panes.has(owner.pane.id) && pendingBefore.panes.size > 0) {
      const inSpec = resolveAnimationLeaf('panesIn', effectiveMotion, pendingBefore.cause)
      if (!inSpec.enabled) return null
      const side = inferPaneEntrySide(owner.pane, pendingBefore.panes)
      const entryFrom = computePaneEntryFromRect(toRect, side, inSpec.minRatio)
      const box = computeClippedReflowBox(entryFrom, toRect, 0)
      return box.active ? box : null
    }
    return null
  }

  function isPaneEnteringNow(paneId) {
    if (enteringPanes.has(paneId)) return true
    if (!pendingBefore || pendingBefore.panes.size === 0 || pendingBefore.panes.has(paneId)) return false
    const inSpec = resolveAnimationLeaf('panesIn', effectiveMotion, pendingBefore.cause)
    return inSpec.enabled && inSpec.style === 'slidefade'
  }

  // Consume pending snapshots after frame-0 render & launch spring/ghost animations.
  $effect(() => {
    // Track solved pane list, tab lists, active indices, and stage size.
    const _sig = solved.paneList
      .map(
        (p) =>
          `${p.id}:${Math.round(p.x)}:${Math.round(p.y)}:${Math.round(p.w)}:${Math.round(p.h)}:${p.config.activeTabIndex}:${p.config.tabs.join(',')}`,
      )
      .join('|')
    const _sz = `${stageSize.width}x${stageSize.height}`
    void _sig
    void _sz

    const revealIds = untrack(() => {
      const ids = pendingRevealPanes
      pendingRevealPanes = new Set()
      return ids
    })
    const before = untrack(() => pendingBefore)
    const nextPillTrackSig = `${_sig}|${collapseInactiveTabs ? 1 : 0}:${collapseAllTabs ? 1 : 0}`
    if (before) {
      const syncGen = ++pillLayoutSyncGen
      untrack(() => {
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
        pendingBefore = null
        scheduleTimer(() => {
          if (syncGen !== pillLayoutSyncGen) return
          if (!overflowBootstrapped) {
            overflowBootstrapped = true
            for (let i = 0; i < solved.paneList.length; i++) revealIds.add(solved.paneList[i].id)
          }
          refreshOverflow(revealIds)
          pills.animate(before.cause, before)
          pillTrackSig = nextPillTrackSig
        }, 0)
      })
    } else if (!resizer.isResizing) {
      const syncGen = ++pillLayoutSyncGen
      const prevPillTrackSig = pillTrackSig
      untrack(() => {
        scheduleTimer(() => {
          if (syncGen !== pillLayoutSyncGen) return
          if (resizer.isResizing) return
          if (!overflowBootstrapped) {
            overflowBootstrapped = true
            for (let i = 0; i < solved.paneList.length; i++) revealIds.add(solved.paneList[i].id)
          }
          refreshOverflow(revealIds)
          let pillsStale = pills.size === 0 || pills.size !== solved.paneList.length
          if (!pillsStale) {
            for (let i = 0; i < solved.paneList.length; i++) {
              if (!pills.has(solved.paneList[i].id)) {
                pillsStale = true
                break
              }
            }
          }
          if (pillsStale) {
            pills.snapAll()
            pills.clearSuppress()
          } else if (prevPillTrackSig && prevPillTrackSig !== nextPillTrackSig) {
            pills.animate('pointer')
          }
          pillTrackSig = nextPillTrackSig
        }, 0)
      })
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
      max: rz.maxRatio,
    })
    if (res.changed) bumpConfig()
    benchMoved += 1
    if (res.ratio < benchMinR) benchMinR = res.ratio
    if (res.ratio > benchMaxR) benchMaxR = res.ratio
  }

  // ── Tabs: activation, add, close, split & keyboard ──

  function handleAddTabClick(paneConfig) {
    disarmDwell()
    focusedPaneId = paneConfig.id
    menuPaneId = null
    pendingRevealPanes.add(paneConfig.id)
    captureBefore('pointer')
    onAddTab?.(paneConfig)
  }

  function handleInsertTabAtGap(pane, index) {
    disarmDwell()
    if (!onAddTab) return
    focusedPaneId = pane.id
    menuPaneId = null
    pendingRevealPanes.add(pane.id)
    captureBefore('pointer')
    const ok = onAddTab(pane.config, index)
    if (ok === false) pendingBefore = null
    else liveAnnouncement = 'Inserted tab'
  }

  function paneAffordancePos(rz, dwell) {
    const size = 18
    if (rz.direction === 'horizontal') {
      const y = Math.round(Math.max(0, Math.min(rz.h - size, dwell.anchorY - rz.y - size / 2)))
      return { x: Math.round((rz.w - size) / 2), y }
    }
    const x = Math.round(Math.max(0, Math.min(rz.w - size, dwell.anchorX - rz.x - size / 2)))
    return { x, y: Math.round((rz.h - size) / 2) }
  }

  function handleInsertPaneAtGutterClick(rz) {
    disarmDwell()
    if (!onInsertPaneAtGutter) return
    if (!canInsertPaneAtGutter(config, rz.id, stageSize, { gap, outerPadding, minPaneW, minPaneH })) {
      pendingBefore = null
      return
    }
    captureBefore('pointer')
    const ok = onInsertPaneAtGutter(rz.id)
    if (ok === false) pendingBefore = null
    else liveAnnouncement = 'Inserted pane'
  }

  function handleCloseTabClick(tabId, cause = 'pointer') {
    captureBefore(cause)
    onCloseTab?.(tabId)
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
        h: tr.height,
      })
    }
    return {
      stripRect: {
        x: sr.x - stageRect.x,
        y: sr.y - stageRect.y,
        w: sr.width,
        h: sr.height,
      },
      tabRects,
    }
  }

  function onTabStripPointerMove(ev, pane) {
    if (!stageNode || dragState || resizer.isAnyActive || !onAddTab) return
    if (hoverDwell && hoverDwell.kind === 'tab' && hoverDwell.paneId === pane.id) return
    if (pane.config.tabs.length < 2) {
      cancelTabDwell(pane.id)
      return
    }
    const point = pointInStage(ev)
    if (!point) return
    const measured = measureTabStripInStage(pane)
    if (!measured) return
    const hit = tabGapInsertion(point, measured.stripRect, measured.tabRects)
    if (!hit) {
      cancelTabDwell(pane.id)
      return
    }
    const key = `tab:${pane.id}:${hit.index}`
    if (hoverDwell?.key === key) return
    armDwell(key, point, {
      kind: 'tab',
      paneId: pane.id,
      index: hit.index,
      x: hit.x,
      y: hit.y,
      localX: hit.x - measured.stripRect.x,
    })
  }

  function onTabStripPointerLeave(pane) {
    cancelTabDwell(pane.id)
  }

  function cancelTabDrag() {
    if (activeDragCapture) {
      releasePointerCapture(activeDragCapture.node, activeDragCapture.pointerId)
      activeDragCapture = null
    }
    forceDragCtl.cancel()
    if (isPinOverlay) onPinDragCancel?.()
    dragState = null
    groupGhost = null
    updateGhostTarget(null)
  }

  const forceDragCtl = createForceDragController({
    node: () => stageNode, panes: () => solved.paneList, clip: resolvePaneClipBox,
    busy: () => resizer.isAnyActive, drag: () => dragState, setDrag: (v) => { dragState = v },
    disarm: disarmDwell, move: onTabPointerMove, up: onTabPointerUp,
  })
  $effect(() => () => forceDragCtl.dispose())

  function onGroupGripPointerDown(ev, pane) {
    if (pane.config.locked || !stageNode) return
    disarmDwell()
    const target = ev.currentTarget
    const pt = pointOf(ev)
    const gripRect = getRect(target)
    const stageRect = getRect(stageNode)
    const payload = groupDragPayload(pane)
    focusedPaneId = pane.id
    menuPaneId = null
    activeDragCapture = { node: target, pointerId: ev.pointerId }
    setPointerCapture(target, ev.pointerId)
    dragState = {
      sourceKind: 'outer',
      sourceGroupId: null,
      sourcePaneId: pane.id,
      sourceGroup: pane.config,
      tabIds: payload.tabIds,
      activeTabId: payload.activeTabId ?? tabIdFallback(pane),
      isGroupDrag: true,
      startX: pt.x,
      startY: pt.y,
      px: pt.x - stageRect.x,
      py: pt.y - stageRect.y,
      grabOffsetX: pt.x - gripRect.x,
      grabOffsetY: pt.y - gripRect.y,
      active: false,
      hover: null,
      lastClientX: pt.x,
      lastClientY: pt.y,
    }
  }

  function tabIdFallback(pane) {
    return pane.config.tabs[pane.config.activeTabIndex] ?? ''
  }

  function paneActiveIndex(group) {
    return Math.max(0, Math.min(group.tabs.length - 1, group.activeTabIndex ?? 0))
  }

  function movePaneGroup(paneId, dir) {
    const res = moveGroupInConfig(config, paneId, dir)
    if (!res.changed) return
    captureBefore('pointer')
    config = res.config
    bumpConfig()
    liveAnnouncement = dir < 0 ? 'Moved group left' : 'Moved group right'
    constrainRevealPanes()
  }

  function constrainRevealPanes() {
    for (let i = 0; i < solved.paneList.length; i++) pendingRevealPanes.add(solved.paneList[i].id)
  }

  function onTabPointerDown(ev, pane, tabId) {
    if (pane.config.locked || !stageNode) return
    disarmDwell()
    const target = ev.currentTarget
    const pt = pointOf(ev)
    const tabRect = getRect(target)
    const stageRect = getRect(stageNode)
    focusedPaneId = pane.id
    menuPaneId = null
    activateTab(pane.config, pane.config.tabs.indexOf(tabId), 'pointer')
    activeDragCapture = { node: target, pointerId: ev.pointerId }
    setPointerCapture(target, ev.pointerId)
    dragState = {
      sourceKind: 'outer',
      sourceGroupId: null,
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
      hover: null,
      lastClientX: pt.x,
      lastClientY: pt.y,
    }
  }

  function configContainsGroupId(cfg, groupId, seen = new Set()) {
    if (!cfg?.root) return false
    const ids = collectTabViewIds(cfg)
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i]
      if (id === groupId) return true
      if (groupLayouts[id] && !seen.has(id)) {
        seen.add(id)
        if (configContainsGroupId(groupLayouts[id], groupId, seen)) return true
      }
    }
    return false
  }

  // Nested GroupContent tab drag source: pointer capture stays on the nested tab,
  // whose move/up handlers bounce back into onTabPointerMove / onTabPointerUp.
  function onNestedTabDragStart(ev, groupId, pane, tabId) {
    if (!stageNode) return
    const target = ev.currentTarget
    const pt = pointOf(ev)
    const tabRect = getRect(target)
    const stageRect = getRect(stageNode)
    menuPaneId = null
    // Focus the outermost pane hosting this (possibly deeply nested) group.
    for (let i = 0; i < solved.paneList.length; i++) {
      const sp = solved.paneList[i]
      if (configContainsGroupId({ root: sp.config }, groupId) || sp.config.tabs.indexOf(groupId) !== -1) {
        focusedPaneId = sp.id
        break
      }
    }
    activeDragCapture = { node: target, pointerId: ev.pointerId }
    setPointerCapture(target, ev.pointerId)
    dragState = {
      sourceKind: 'group',
      sourceGroupId: groupId,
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
      hover: null,
      lastClientX: pt.x,
      lastClientY: pt.y,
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
    if (dragState.isGroupDrag) {
      const srcPane = solved.paneList.find((p) => p.config === dragState.sourceGroup)
      groupGhost = active
        ? { x: px + 30, y: py + 30, w: srcPane?.w ?? 220, h: srcPane?.h ?? 140, label: dragState.sourceGroup.tabs[paneActiveIndex(dragState.sourceGroup)] ?? 'Group' }
        : null
    }
    if (isPinOverlay) {
      const outsideStage =
        pt.x < stageRect.x || pt.x > stageRect.x + stageRect.width || pt.y < stageRect.y || pt.y > stageRect.y + stageRect.height
      if (outsideStage && onPinDragMove) {
        dragState = { ...dragState, active, px, py, hover: null, lastClientX: pt.x, lastClientY: pt.y }
        updateGhostTarget(null)
        onPinDragMove(pt.x, pt.y, {
          sourceGroup: dragState.sourceGroup,
          tabIds: dragState.tabIds,
          activeTabId: dragState.activeTabId,
          active,
          grabOffsetX: dragState.grabOffsetX,
          grabOffsetY: dragState.grabOffsetY,
        })
        return
      }
      onPinDragCancel?.()
    }
    const targetPanes = nestedPaneTargets.length > 0 ? [...nestedPaneTargets, ...solved.paneList] : solved.paneList
    let hover = computeDropHover({
      panes: targetPanes,
      point: { x: px, y: py },
      sourceTabGroup: dragState.sourceGroup,
      dragMode: 'tab',
      dragTabCount: dragState.tabIds.length,
      panePadding,
      borderWidth,
      tabBarHeight,
      toolbarHeight: (pane) => toolbarHeightForPane(pane, viewToolbars, toolbarHeight, viewSidebars),
      toolbarSide: 'top',
      gap,
      minPaneW,
      minPaneH,
      canDropSide: () => true,
      measureTabStrip: measureTabStripInStage,
    })
    if (dragState.isGroupDrag && hover && hover.pane && isInvalidGroupTarget(dragState.sourceGroup, hover.pane, groupLayouts)) {
      hover = null
    }
    if (hover && hover.pane && hover.pane.groupId) {
      // Nested targets use the smaller group minimums for edge splits.
      if (hover.kind === 'edge') {
        const ok = canSplitRect(hover.pane, hover.side, {
          gap,
          outerPadding: 0,
          minPaneW: HORIZON_METRICS.groupMinW,
          minPaneH: HORIZON_METRICS.groupMinH,
        })
        hover = { ...hover, blocked: !ok }
      }
      // A Group tab cannot be dragged into its own (or any) nested group layout yet.
      if (dragState.sourceKind === 'outer') {
        for (let t = 0; t < dragState.tabIds.length; t++) {
          if (groupLayouts[dragState.tabIds[t]]) hover = { ...hover, blocked: true }
        }
      }
    }
    dragState = {
      ...dragState,
      active,
      px,
      py,
      hover,
      lastClientX: pt.x,
      lastClientY: pt.y,
    }
    updateGhostTarget(
      hover ? hover.ghostRect : null,
      hover ? { kind: hover.kind, blocked: hover.blocked, external: false } : null
    )
  }

  function computeExternalHover(clientX, clientY, sourceGroup, tabIds) {
    if (!stageNode) return null
    const stageRect = getRect(stageNode)
    const px = clientX - stageRect.x
    const py = clientY - stageRect.y
    if (px < 0 || py < 0 || px > stageRect.width || py > stageRect.height) return null
    const targetPanes = nestedPaneTargets.length > 0 ? [...nestedPaneTargets, ...solved.paneList] : solved.paneList
    let hover = computeDropHover({
      panes: targetPanes,
      point: { x: px, y: py },
      sourceTabGroup: sourceGroup,
      dragMode: 'tab',
      dragTabCount: (tabIds || []).length,
      panePadding,
      borderWidth,
      tabBarHeight,
      toolbarHeight: (pane) => toolbarHeightForPane(pane, viewToolbars, toolbarHeight, viewSidebars),
      toolbarSide: 'top',
      gap,
      minPaneW,
      minPaneH,
      canDropSide: () => true,
      measureTabStrip: measureTabStripInStage,
    })
    if (hover && hover.pane && hover.pane.groupId && hover.kind === 'edge') {
      const ok = canSplitRect(hover.pane, hover.side, {
        gap,
        outerPadding: 0,
        minPaneW: HORIZON_METRICS.groupMinW,
        minPaneH: HORIZON_METRICS.groupMinH,
      })
      hover = { ...hover, blocked: !ok }
    }
    return hover
  }

  function externalDragMove(clientX, clientY, payload) {
    if (!payload) return null
    const hover = computeExternalHover(clientX, clientY, payload.sourceGroup, payload.tabIds || [])
    const active = Boolean(payload.active)
    externalDrag = { active, hover }
    updateGhostTarget(
      active && hover ? hover.ghostRect : null,
      active && hover ? { kind: hover.kind, blocked: hover.blocked, external: true } : null
    )
    return hover
  }

  function externalDragEnd(clientX, clientY, payload) {
    const hover = computeExternalHover(clientX, clientY, payload?.sourceGroup, payload?.tabIds || [])
    externalDrag = null
    updateGhostTarget(null)
    if (!hover || hover.blocked) return null
    return {
      targetKind: hover.pane.groupId ? 'group' : 'outer',
      targetGroupId: hover.pane.groupId ?? null,
      targetPaneId: hover.pane.id,
      hoverKind: hover.kind,
      side: hover.side ?? null,
      tabIndex: hover.tabIndex ?? null,
    }
  }

  function externalDragCancel() {
    externalDrag = null
    updateGhostTarget(null)
  }

  function shakeTargetPane(targetPane) {
    if (!targetPane) return
    if (targetPane.groupId) {
      for (let i = 0; i < solved.paneList.length; i++) {
        if (solved.paneList[i].id === targetPane.outerPaneId) {
          triggerPaneShake(solved.paneList[i].id)
          return
        }
      }
      return
    }
    triggerPaneShake(targetPane.id)
  }

  function onTabPointerUp() {
    if (!dragState) return
    const current = dragState
    if (isPinOverlay && onPinDragEnd && current.lastClientX !== undefined && stageNode) {
      const sr = getRect(stageNode)
      const outside =
        current.lastClientX < sr.x || current.lastClientX > sr.x + sr.width || current.lastClientY < sr.y || current.lastClientY > sr.y + sr.height
      if (outside) {
        cancelTabDrag()
        onPinDragEnd(current.lastClientX, current.lastClientY, {
          sourceGroup: current.sourceGroup,
          tabIds: [...current.tabIds],
          activeTabId: current.activeTabId,
        })
        return
      }
    }
    cancelTabDrag()
    if (current.isGroupDrag) liveAnnouncement = current.hover ? 'Group moved' : 'Group move cancelled'
    if (!current.active || !current.hover || !config?.root) return
    if (current.hover.blocked) {
      shakeTargetPane(current.hover.pane)
      return
    }
    const targetIsGroup = Boolean(current.hover.pane.groupId)
    if (current.sourceKind !== 'group' && !targetIsGroup) {
      captureBefore('pointer')
      const res = commitDropHover({
        config,
        source: current.sourceGroup,
        hover: current.hover,
        tabIds: current.tabIds,
        activeTabId: current.activeTabId,
      })
      if (res.committed) bumpConfig()
      else pendingBefore = null
      return
    }
    onCrossBoundaryDrop?.({
      sourceKind: current.sourceKind,
      sourceGroupId: current.sourceGroupId,
      sourcePaneId: current.sourcePaneId,
      tabIds: [...current.tabIds],
      activeTabId: current.activeTabId,
      targetKind: targetIsGroup ? 'group' : 'outer',
      targetGroupId: current.hover.pane.groupId ?? null,
      targetPaneId: current.hover.pane.id,
      hoverKind: current.hover.kind,
      side: current.hover.side ?? null,
      tabIndex: current.hover.tabIndex ?? null,
    })
  }

  // ── Resizers: pure core pointer / equalize / keyboard nudge ──
</script>

<box
  {@attach attachStage}
  objectName="horizon-stage"
  role="application"
  aria-label="Horizon workspace"
  class="relative flex-1 min-h-0 min-w-0 w-full bg-transparent overflow-hidden"
  onpointerdown={(ev) => forceDragCtl.pointerDown(ev)}
  onpointermove={(ev) => forceDragCtl.pointerMove(ev)}
  onpointerup={() => forceDragCtl.pointerUp()}
  onpointercancel={() => forceDragCtl.pointerUp()}
  oncontextmenu={(ev) => emitContextMenu(ev, { region: 'workspace' })}>
  <!-- Layer 0: Retiring pane fade-out ghosts (chrome-only, behind live panes) -->
  {#each retiringGhosts as g (g.key)}
    <box
      objectName={`retiring-ghost-${g.paneId}`}
      x={g.x}
      y={g.y}
      width={g.w}
      height={g.h}
      class={`absolute pointer-events-none rounded-[var(--hl-radius-2)] border overflow-hidden ${isGlass ? `border-[${HL_GLASS.borderLayer2}] bg-[${HL_GLASS.layer2}]` : 'border-[var(--hl-frame)]/40 bg-[var(--hl-layer2)]'} opacity-${Math.round((1 - (g.eased ?? 0)) * 100)} zoom-[${(1 - (1 - RETIRE_SCALE) * (g.eased ?? 0)).toFixed(3)}]`}>
      <box class="px-2 py-2">
        <text class="text-xs text-[var(--hl-muted)]">{g.title}</text>
      </box>
    </box>
  {/each}

  <!-- Layer 1: Flat keyed panes (Translate + Clip outer wrapper, final-size inner card) -->
  {#each solved.paneList as pane (pane.id)}
    {const pClip = $derived(resolvePaneClipBox(pane))}
    {const isShaking = $derived(shakeState && shakeState.paneId === pane.id)}
    {const shakeDx = $derived(isShaking ? shakeState.dx : 0)}
    {const px = $derived((pClip ? pClip.x : pane.x) + shakeDx)}
    {const py = $derived(pClip ? pClip.y : pane.y)}
    {const pw = $derived(pClip ? pClip.w : pane.w)}
    {const ph = $derived(pClip ? pClip.h : pane.h)}
    {const pill = $derived(pills.get(pane.id))}
    {const activeTabId = $derived(pane.config.tabs[pane.config.activeTabIndex])}
    {const paneFs = $derived(paneFullscreenActive(config))}
    {const activeIsGroup = $derived(Boolean(activeTabId && groupLayouts[activeTabId]))}
    {const activeIsDragging = $derived(Boolean(
      dragState && dragState.active && activeTabId && dragState.tabIds.indexOf(activeTabId) !== -1,
    ))}
    {const isPaneEntering = $derived(isPaneEnteringNow(pane.id))}
    {const paneFocused = $derived(effectiveFocusedPaneId === pane.id)}
    {const well = $derived(chrome.contentRect(pane))}
    {const tabSlide = $derived(tabSlides.get(pane.id))}
    {const paneSliding = $derived(Boolean(tabSlide && tabSlide.toViewId === activeTabId && pane.config.tabs.indexOf(tabSlide.fromViewId) !== -1))}
    {const chromeRow = $derived(chrome.chromeRow(pane))}
    {const chromeEntry = $derived(chrome.toolbarEntry(pane.id))}
    {const viewToolbar = $derived(chromeEntry ? chromeEntry.toolbar : chromeRow.toolbar)}
    {const leftSidebar = $derived(chromeEntry ? chromeEntry.leftSidebar : chromeRow.leftSidebar)}
    {const rightSidebar = $derived(chromeEntry ? chromeEntry.rightSidebar : chromeRow.rightSidebar)}
    {const toolbarH = $derived(chrome.toolbarHeight(pane))}
    {const toolbarProgress = $derived(chromeEntry ? chromeEntry.progress : 1)}
    {const tabMetrics = $derived(chrome.tabbarMetrics(pane))}
    {const tabH = $derived(tabMetrics.height)}
    {const tabP = $derived(tabMetrics.progress)}
    {const tabHClass = $derived(`h-[${tabH}px]`)}
    {const tabWClass = $derived(`w-[${tabH}px]`)}
    {const sideRects = $derived(chrome.sidebarRects(pane))}
    {const leftSidebarOpen = $derived(chrome.isSidebarOpen(pane, 'left'))}
    {const rightSidebarOpen = $derived(chrome.isSidebarOpen(pane, 'right'))}
    {const faceBg = $derived(isGlass ? HL_GLASS.layer2 : HL.layer2)}
    {const singlePane = $derived(solved.paneList.length <= 1)}
    {const flush = $derived(!isPaneGrouped(pane.config))}
    {const pInset = $derived(flush ? 0 : panePadding)}
    {const pBorder = $derived(flush ? 0 : borderWidth)}
    {const pHeaderGap = $derived(flush ? 0 : headerGap)}
    {const faceBorder = $derived(isShaking
      ? 'border-[var(--hl-tone-danger)]'
      : singlePane
        ? 'border-transparent'
        : paneFocused
          ? 'border-[var(--hl-accent)]'
          : isGlass
            ? isLitRim
              ? `border-[${HL_GLASS.rim}]`
              : `border-[${HL_GLASS.borderLayer2}]`
            : isLitRim
              ? `border-[${HL_GLASS.solidRim}]`
              : 'border-[var(--hl-frame)]/40')}
    {const rimTopColor = $derived(isGlass
      ? paneFocused
        ? HL_GLASS.rimTopFocused
        : HL_GLASS.rimTop
      : paneFocused
        ? HL_GLASS.solidRimTopFocused
        : HL_GLASS.solidRimTop)}
    {const wellClass = $derived(flush ? 'absolute' : `absolute ${wellSurfaceClass(paneFocused)}`)}
    {const barHover = $derived(isGlass
      ? `hover:bg-[${HL_GLASS.layer3hover}]`
      : 'hover:bg-[var(--hl-layer3hover)]')}
    {const ov = $derived(overflowByPane.get(pane.id))}
    {const scrollX = $derived(ov ? ov.scrollX : 0)}
    {const compactHeader = $derived(pane.w < 360)}
    {const minimalHeader = $derived(pane.w < 250)}
    {const collapseActiveTab = $derived(compactHeader && collapseInactiveTabs)}
    <box
      objectName={`pane-${pane.id}`}
      role="group"
      aria-label="Pane"
      class={`absolute ${flush ? '' : 'rounded-[var(--hl-radius-2)]'} overflow-hidden transition-opacity duration-150 ease-out ${isPaneEntering ? 'opacity-0' : dragState?.isGroupDrag && dragState.active && dragState.sourceGroup === pane.config ? 'opacity-55' : 'opacity-100'}`}
      x={px}
      y={py}
      width={pw}
      height={ph}
      onpointerenter={() => { if (!dragState) focusedPaneId = pane.id }}
      onpointerdown={() => { disarmDwell(); focusedPaneId = pane.id; menuPaneId = null; setFocusBand(null, pane.id, 'body') }}
      oncontextmenu={(ev) => emitContextMenu(ev, { region: 'pane', paneId: pane.id, tabId: activeTabId })}>
      <box
        class={flush
          ? 'absolute overflow-hidden'
          : `absolute rounded-[var(--hl-radius-2)] border bg-[${faceBg}] overflow-hidden ${faceBorder}`}
        x={0}
        y={0}
        width={Math.max(0, flush ? pane.w : pane.w - 1)}
        height={Math.max(0, flush ? pane.h : pane.h - 1)}>
        <!-- L3 content well backdrop (hidden when a Group tab is active: the nested stage fills the well) -->
        {#if !activeIsGroup}
          <box
            objectName={`pane-well-${pane.id}`}
            role="region"
            aria-label="View content"
            x={well.x - pane.x - pBorder}
            y={well.y - pane.y - pBorder}
            width={well.w}
            height={well.h}
            class={`${wellClass} opacity-100`}
            onpointerenter={() => setFocusBand(null, pane.id, 'body')}></box>
        {/if}
        {#if !paneSliding && sideRects.leftRect && sideRects.left}
          <ViewSidebar
            objectName={`pane-sidebar-left-${pane.id}`}
            side="left"
            sidebar={sideRects.left}
            progress={sideRects.left.progress ?? 1}
            x={sideRects.leftRect.x - pane.x - pBorder}
            y={sideRects.leftRect.y - pane.y - pBorder}
            width={sideRects.leftRect.w}
            height={sideRects.leftRect.h}
            {material}
            onAction={(actionId) => onSidebarAction?.(activeTabId, 'left', actionId)} />
        {/if}
        {#if !paneSliding && sideRects.rightRect && sideRects.right}
          <ViewSidebar
            objectName={`pane-sidebar-right-${pane.id}`}
            side="right"
            sidebar={sideRects.right}
            progress={sideRects.right.progress ?? 1}
            x={sideRects.rightRect.x - pane.x - pBorder}
            y={sideRects.rightRect.y - pane.y - pBorder}
            width={sideRects.rightRect.w}
            height={sideRects.rightRect.h}
            {material}
            onAction={(actionId) => onSidebarAction?.(activeTabId, 'right', actionId)} />
        {/if}
        {#if isLitRim && !singlePane && !flush}
          <box
            objectName={`pane-rim-${pane.id}`}
            class={`absolute top-0 left-2 right-2 h-px pointer-events-none bg-[${rimTopColor}]`}></box>
        {/if}
        {#if tabH > 0.5}
        <box
          {@attach attachTabBar(pane.id)}
          objectName={`tabbar-${pane.id}`}
          role="toolbar"
          aria-label="Tab bar"
          tabindex={-1}
          x={pInset}
          y={pInset}
          width={Math.max(0, pane.w - (pBorder + pInset) * 2)}
          height={tabH}
          class="absolute flex flex-row items-center gap-1 min-w-0"
          onpointerenter={() => setFocusBand(null, pane.id, 'chrome')}
          oncontextmenu={(ev) => emitContextMenu(ev, { region: 'tabbar', paneId: pane.id, tabId: activeTabId })}>
          <!-- Strip cluster: sole flex-1 child so + stays on the tab row (not centered vs grip). -->
          <box class="flex flex-1 min-w-0 flex-row items-center gap-1">
          <!-- Tab viewport: clips + scrolls the strip; subtle edge rules mark overflow -->
          <box
            {@attach attachTabViewport(pane.id)}
            objectName={`tabviewport-${pane.id}`}
            class={`relative z-1 flex flex-row items-center ${tabHClass} min-w-0 shrink overflow-hidden ${ov?.leftCount > 0 ? 'mask-l-from-[58px]' : ''} ${ov?.rightCount > 0 ? 'mask-r-from-[58px]' : ''} ${!ov || (ov.leftCount === 0 && ov.rightCount === 0) ? 'mask-none' : ''}`}>
            {#if pill}
              <box
                objectName={`active-pill-${pane.id}`}
                x={pill.x}
                y={pill.y}
                width={pill.w}
                height={Math.max(0, tabH)}
                class={`absolute z-0 pointer-events-none rounded transition-opacity duration-${TAB_PILL_OPACITY_MS} ease-out ${isGlass ? `bg-[${HL_GLASS.tabActiveBg}]` : 'bg-[var(--hl-tab-active-bg)]'} ${activeIsDragging ? `opacity-${Math.round(TAB_PILL_DRAG_OPACITY * 100)}` : 'opacity-100'}`}></box>
            {/if}
            {const stripW = $derived(pills.getStripWidth(pane.id))}
            <box
              {@attach attachTabStrip(pane.id)}
              objectName={`tabs-${pane.id}`}
              role="tablist"
              tabindex={-1}
              width={stripW ?? undefined}
              class={`relative z-1 ${tabHClass} shrink-0 ${ov && ov.maxScroll > 1 && scrollX > 0.5 ? `translate-x-[-${scrollX.toFixed(2)}px]` : ''}`}
              onpointermove={(ev) => onTabStripPointerMove(ev, pane)}
              onpointerleave={() => onTabStripPointerLeave(pane)}>
              {#each pane.config.tabs as tabId, idx (tabId)}
                {const isActive = $derived(idx === pane.config.activeTabIndex)}
                {const isCollapsed = $derived(collapseAllTabs || (collapseInactiveTabs && (!isActive || collapseActiveTab)))}
                {const tRect = $derived(pills.getTab(pane.id, tabId))}
                {const tabTitle = $derived(resolveViewTitle(viewTitles, tabId))}
                {const longTitle = $derived(tabTitle.length > 16)}
                {const isDraggingThis = $derived(Boolean(dragState && dragState.active && dragState.tabIds.indexOf(tabId) !== -1))}
                {const enterEntry = $derived(enteringTabs.get(tabId))}
                {const isEntering = $derived(Boolean(enterEntry))}
                {const enterEased = $derived(enterEntry ? (enterEntry.eased ?? 0) : 1)}
                {const enterTransform = $derived(tabEnterClass(isEntering, enterEased, effectiveHoverMs))}
                {const tabRest = $derived(isGlass
                  ? `bg-transparent border-transparent hover:bg-[${HL_GLASS.layer3hover}]`
                  : 'bg-transparent border-transparent hover:bg-[var(--hl-layer3hover)]')}
                {const isGroupTab = $derived(Boolean(groupLayouts[tabId]))}
                {const favicon = $derived(resolveViewFavicon(viewFavicons, tabId))}
                {const fadePct = $derived(isEntering ? Math.round((0.35 + 0.65 * enterEased) * 100) : isDraggingThis ? Math.round(TAB_PILL_DRAG_OPACITY * 100) : 100)}
                {const activeBorder = $derived(isGlass
                  ? (pill ? 'bg-transparent border-transparent' : `bg-[${HL_GLASS.tabActiveBg}] border-transparent`)
                  : (pill ? 'bg-transparent border-transparent' : 'bg-[var(--hl-tab-active-bg)] border-transparent'))}
                <box
                  {@attach attachTabEl(pane.id, tabId)}
                  objectName={`tab-${tabId}`}
                  role="tab"
                  aria-selected={isActive}
                  tabindex={isActive ? 0 : -1}
                  x={tRect ? tRect.x : undefined}
                  y={tRect ? 0 : undefined}
                  width={tRect ? tRect.w : undefined}
                  height={tRect ? tabH : undefined}
                  class={`group ${tRect ? 'absolute' : 'relative'} z-1 flex flex-row items-center ${tabHClass} shrink-0 rounded border cursor-grab overflow-hidden pl-[5px] pr-2 gap-[6px] ${isActive ? activeBorder : tabRest} ${isDraggingThis ? 'border-dashed border-[var(--hl-accent)]' : ''} ${enterTransform} opacity-${fadePct}`}
                  onpointerdown={(ev) => onTabPointerDown(ev, pane, tabId)}
                  onpointermove={onTabPointerMove}
                  onpointerup={onTabPointerUp}
                  onpointercancel={cancelTabDrag}
                  onkeydown={(ev) => onTabKeyDown(ev, pane, idx, tabId)}
                  oncontextmenu={(ev) => emitContextMenu(ev, { region: 'tab', paneId: pane.id, tabId })}>
                  {#if favicon}
                    <image objectName={`tab-favicon-${tabId}`} src={favicon} class="w-3 h-3 shrink-0 object-contain" />
                  {:else}
                    <icon name={resolveViewIcon(viewIcons, tabId)} class={`w-3 h-3 shrink-0 text-[${isGroupTab ? 'var(--hl-tone-success)' : 'var(--hl-accent)'}]`} />
                  {/if}
                  <box
                    class={`flex flex-row items-center gap-[6px] shrink-0 transition-opacity duration-${TAB_CLOSE_REVEAL_MS} ease-out ${isCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
                    <text
                      {@attach attachTabLabel(pane.id, tabId)}
                      objectName={`tab-label-${tabId}`}
                      class={`text-[11px] font-medium whitespace-nowrap ${longTitle ? 'truncate max-w-[112px]' : ''} ${isActive ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)] group-hover:text-[var(--hl-fg)]'}`}>
                      {tabTitle}
                    </text>
                    <button
                      objectName={`tab-close-${tabId}`}
                      aria-label="Close tab"
                      class={`flex items-center justify-center w-4 h-4 rounded-[3px] shrink-0 ${isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'} hover:bg-[var(--hl-fg)]/14`}
                      onpointerdown={(ev) => ev.stopPropagation?.()}
                      onclick={(ev) => {
                        ev.stopPropagation?.()
                        handleCloseTabClick(tabId, 'pointer')
                      }}>
                      <icon name="x" class="w-3 h-3 text-[var(--hl-muted)]" />
                    </button>
                  </box>
                </box>
              {/each}
              {#if hoverDwell && hoverDwell.kind === 'tab' && hoverDwell.paneId === pane.id}
                <button
                  objectName={`tab-gap-add-${pane.id}-${hoverDwell.index}`}
                  aria-label="Insert tab here"
                  x={Math.round(hoverDwell.localX - 8)}
                  y={Math.max(0, Math.round((tabH - 16) / 2))}
                  class="absolute z-[5] flex items-center justify-center w-4 h-4 rounded-full border border-[var(--hl-accent)] bg-[var(--hl-popover)]"
                  onpointerdown={(ev) => ev.stopPropagation?.()}
                  onclick={(ev) => {
                    ev.stopPropagation?.()
                    handleInsertTabAtGap(pane, hoverDwell.index)
                  }}>
                  <icon name="plus" class="w-2.5 h-2.5 text-[var(--hl-accent)]" />
                </button>
              {/if}
            </box>
            <!-- Subtle solid overflow edge rules (click to scroll one tab; no counters/fade) -->
            <button
              objectName={`tab-scroll-left-${pane.id}`}
              aria-label="Scroll tabs left"
              class={`group absolute z-2 left-0 top-0 ${tabHClass} w-[10px] flex items-center justify-center transition-opacity duration-150 ${ov && ov.leftCount > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
              onclick={() => { const t = nextStepScrollTarget(overflowByPane.get(pane.id), -1); if (t != null) animatePaneScroll(pane.id, t) }}>
              <box class={`w-px h-4 rounded-full ${isGlass ? 'bg-[var(--hl-fg)]/35 group-hover:bg-[var(--hl-fg)]/75' : 'bg-[var(--hl-frame)] group-hover:bg-[var(--hl-fg)]/60'}`}></box>
            </button>
            <button
              objectName={`tab-scroll-right-${pane.id}`}
              aria-label="Scroll tabs right"
              class={`group absolute z-2 right-0 top-0 ${tabHClass} w-[10px] flex items-center justify-center transition-opacity duration-150 ${ov && ov.rightCount > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
              onclick={() => { const t = nextStepScrollTarget(overflowByPane.get(pane.id), 1); if (t != null) animatePaneScroll(pane.id, t) }}>
              <box class={`w-px h-4 rounded-full ${isGlass ? 'bg-[var(--hl-fg)]/35 group-hover:bg-[var(--hl-fg)]/75' : 'bg-[var(--hl-frame)] group-hover:bg-[var(--hl-fg)]/60'}`}></box>
            </button>
          </box>
          {#if !minimalHeader}
            <button
              objectName={`tab-add-${pane.id}`}
              aria-label="New tab"
              class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded shrink-0 ${PRESS_ICON_MOTION} bg-transparent ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
              onclick={() => handleAddTabClick(pane.config)}>
              <icon name="plus" class="w-3 h-3 text-[var(--hl-muted)]" />
            </button>
          {/if}
          <box
            objectName={`group-grip-${pane.id}`}
            role="button"
            tabindex={0}
            aria-label="Drag group"
            class={`flex-1 min-w-6 ${tabHClass} rounded cursor-grab`}
            onpointerdown={(ev) => onGroupGripPointerDown(ev, pane)}
            onpointermove={onTabPointerMove}
            onpointerup={onTabPointerUp}
            onpointercancel={cancelTabDrag}></box>
          </box>
          <button
            objectName={`pane-menu-${pane.id}`}
            aria-label="Pane menu"
            aria-expanded={menuPaneId === pane.id}
            class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border shrink-0 ${menuPaneId === pane.id ? `bg-[${isGlass ? HL_GLASS.layer3hover : HL.layer3hover}] border-transparent` : `border-transparent ${barHover}`}`}
            onclick={() => togglePaneMenu(pane.id)}>
            <icon name="more-horizontal" class={`w-3 h-3 ${menuPaneId === pane.id ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)]'}`} />
          </button>
          {#if !compactHeader}
            {#if !isPinOverlay}
              <button
                objectName={`pane-pin-${pane.id}`}
                aria-label="Pin active tab"
                class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border border-transparent shrink-0 ${barHover}`}
                onclick={() => onPinActiveTab?.(pane.id, activeTabId)}>
                <icon name="pin" class="w-3 h-3 text-[var(--hl-muted)]" />
              </button>
            {:else}
              <button
                objectName={`pane-unpin-${pane.id}`}
                aria-label="Unpin active tab"
                class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border border-transparent shrink-0 ${barHover}`}
                onclick={() => onUnpinActive?.(pane.id, activeTabId)}>
                <icon name="pin-off" class="w-3 h-3 text-[var(--hl-muted)]" />
              </button>
            {/if}
          {/if}
          {#if !compactHeader}
            <button
              objectName={`pane-fullscreen-${pane.id}`}
              aria-label={paneFs ? 'Exit pane fullscreen' : 'Pane fullscreen'}
              class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border border-transparent shrink-0 ${barHover}`}
              onclick={() => togglePaneFullscreenForView(activeTabId)}>
              <icon name={paneFs ? 'minimize' : 'maximize'} class="w-3 h-3 text-[var(--hl-muted)]" />
            </button>
          {/if}
          {#if !compactHeader}
            <button
              objectName={`pane-close-${pane.id}`}
              aria-label="Close pane"
              class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border border-transparent shrink-0 ${PRESS_ICON_MOTION} hover:bg-[var(--hl-tone-danger)]/18 hover:border-[var(--hl-tone-danger)]/55`}
              onclick={() => handleClosePaneClick(pane)}>
              <icon name="x" class="w-3 h-3 text-[var(--hl-muted)]" />
            </button>
          {/if}
        </box>
        {/if}
        {#if viewToolbar || leftSidebar || rightSidebar}
          <ViewToolbar
            objectName={`pane-toolbar-${pane.id}`}
            toolbar={viewToolbar}
            {leftSidebar}
            {rightSidebar}
            leftOpen={leftSidebarOpen}
            rightOpen={rightSidebarOpen}
            height={toolbarH}
            progress={toolbarProgress}
            x={pInset}
            y={pInset + tabH + pHeaderGap * tabP}
            width={Math.max(0, pane.w - (pBorder + pInset) * 2)}
            {material}
            {resolveEntities}
            {onOpenEntity}
            onAction={(actionId) => onToolbarAction?.(activeTabId, actionId)}
            onNavigate={(url) => { if (activeTabId) onToolbarNavigate?.(activeTabId, url) }}
            onToggleSidebar={(side) => chrome.toggleSidebar(pane, side)} />
        {/if}
      </box>
    </box>
  {/each}

  <!-- Layer 2: Flat keyed view hosts across outer panes + nested groups (m:1) -->
  {#each orderedViewIds as viewId (viewId)}
    {const owner = $derived(viewOwnership.ownerMap.get(viewId))}
    {const nested = $derived(nestedLeafViews.get(viewId))}
    {const isNestedLeaf = $derived(!owner && Boolean(nested))}
    {const rect = $derived(isNestedLeaf ? nested.rect : owner ? chrome.contentRect(owner.pane) : { x: 0, y: 0, w: 0, h: 0 })}
    {const vClip = $derived(isNestedLeaf ? null : resolveViewClipBox(viewId, owner, rect))}
    {const isShaking = $derived(!isNestedLeaf && owner && shakeState && shakeState.paneId === owner.pane.id)}
    {const shakeDx = $derived(isShaking ? shakeState.dx : 0)}
    {const isViewPaneEntering = $derived(!isNestedLeaf && Boolean(owner && isPaneEnteringNow(owner.pane.id)))}
    {const isGroupView = $derived(!isNestedLeaf && Boolean(groupLayouts[viewId]))}
    {const slide = $derived(isNestedLeaf ? nestedLeafSlideViews.get(viewId) : tabSlideViews.get(viewId))}
    {const slideDx = $derived(slide ? slide.dx : 0)}
    {const slideOpacityPct = $derived(slide ? Math.round(Math.max(0, Math.min(1, slide.opacity ?? 1)) * 100) : 100)}
    {const isSlideOutgoing = $derived(Boolean(slide && slide.outgoing))}
    {const isSlideIncoming = $derived(Boolean(slide && !slide.outgoing))}
    {const slideCardClass = $derived(slide && owner && !isGroupView ? wellSurfaceClass(effectiveFocusedPaneId === owner.pane.id) : '')}
    {const viewVisible = $derived(isNestedLeaf
      ? Boolean(nested.visible || isSlideOutgoing || isSlideIncoming)
      : Boolean(owner && (owner.isActive || isSlideOutgoing || isSlideIncoming)))}
    {const wrapperClass = $derived(isNestedLeaf
      ? `absolute overflow-hidden rounded ${viewVisible ? '' : 'hidden'} ${isSlideOutgoing ? 'pointer-events-none' : ''}`
      : `absolute overflow-hidden transition-opacity duration-150 ease-out ${isGroupView ? 'rounded-[var(--hl-radius-2)]' : 'rounded-[var(--hl-radius-well)]'} ${isViewPaneEntering ? 'opacity-0' : 'opacity-100'}${viewVisible ? '' : ' hidden'} ${isSlideOutgoing ? 'pointer-events-none' : ''}`)}
    <box
      objectName={isNestedLeaf ? `group-view-${viewId}` : `view-${viewId}`}
      x={(vClip ? vClip.x : rect.x) + shakeDx}
      y={vClip ? vClip.y : rect.y}
      width={vClip ? vClip.w : rect.w}
      height={vClip ? vClip.h : rect.h}
      class={wrapperClass}>
      <box
        objectName={`view-slide-${viewId}`}
        class={`absolute ${slideCardClass} opacity-${slideOpacityPct} ${slideDx ? `translate-x-[${slideDx}px]` : ''}`}
        x={0}
        y={0}
        width={rect.w}
        height={rect.h}>
        {#if isGroupView}
          <GroupContent
            groupId={viewId}
            config={groupLayouts[viewId]}
            {motion}
            {motionOptions}
            {clock}
            activeDragTabIds={dragState && dragState.active ? dragState.tabIds : null}
            width={rect.w}
            height={rect.h}
            {material}
            {rim}
            {viewToolbars}
            {viewSidebars}
            {toolbarHeight}
            {tabBarHeight}
            {onToolbarAction}
            {onToolbarNavigate}
            {onRequestClosePane}
            {onSidebarAction}
            {onSidebarToggle}
            sidebarOpenState={groupSidebarOpen}
            onSidebarOpenStateChange={(next) => { groupSidebarOpen = next }}
            onSidebarPresenceChange={handleGroupSidebarPresence}
            {collapseInactiveTabs}
            {collapseAllTabs}
            {groupLayouts}
            groupFocusMap={nestedFocusByGroup}
            onGroupFocusChange={(gid, pid) => setGroupFocus(gid, pid)}
            {viewTitles}
            {viewIcons}
            {viewFavicons}
            onGroupConfigChange={onGroupConfigChange}
            onGroupAllocateView={onGroupAllocateView}
            onGroupClose={onGroupClose}
            onGroupPinView={onGroupPinView}
            onNewGroupTab={onNewGroupTab}
            onOuterFocus={() => { if (owner) focusedPaneId = owner.pane.id }}
            onFocusBandChange={(gid, pid, band) => setFocusBand(gid, pid, band)}
            nodeRegistry={groupNodeRegistry}
            onGroupTabDragStart={onCrossBoundaryDrop ? (gid, ev, pane, tabId) => onNestedTabDragStart(ev, gid, pane, tabId) : undefined}
            onTabDragMove={onCrossBoundaryDrop ? onTabPointerMove : undefined}
            onTabDragUp={onCrossBoundaryDrop ? onTabPointerUp : undefined}
            onTabDragCancel={onCrossBoundaryDrop ? cancelTabDrag : undefined}
            onNestedSlides={handleNestedSlides}
            onContextMenu={(info) => onContextMenu?.({ ...info, scope: contextScope })} />
        {:else if !plainViews}
          <ViewCard
            {viewId}
            title={resolveViewTitle(viewTitles, viewId)}
            uri={viewUris[viewId] ?? ''}
            icon={resolveViewIcon(viewIcons, viewId)}
            labelW={isNestedLeaf ? nested.labelW : owner ? owner.pane.w : rect.w}
            labelH={isNestedLeaf ? nested.labelH : owner ? owner.pane.h : rect.h}
            frameW={rect.w}
            frameH={rect.h}
            depth={isNestedLeaf ? nested.depth : 0}
            onActivate={
              isNestedLeaf
                ? () => {
                    focusNestedLeaf(nested)
                    menuPaneId = null
                  }
                : undefined
            } />
        {/if}
      </box>
    </box>
  {/each}

  {#if groupGhost}
    <box
      objectName="group-drag-ghost"
      x={groupGhost.x}
      y={groupGhost.y}
      width={groupGhost.w}
      height={groupGhost.h}
      class={`absolute z-[8000] pointer-events-none rounded-[var(--hl-radius-2)] border px-2 py-1 ${isGlass ? 'border-[var(--hl-accent)] bg-[var(--hl-tab-active-bg)]/88' : 'border-[var(--hl-accent)] bg-[var(--hl-tab-active-bg)]'}`}>
      <text class="text-[11px] font-medium text-[var(--hl-fg)]">{groupGhost.label}</text>
    </box>
  {/if}
  <box objectName="live-announcement" role="status" aria-live="polite" class="absolute w-px h-px opacity-0 overflow-hidden pointer-events-none" x={0} y={0}>
    <text class="text-[10px] text-[var(--hl-fg)]">{liveAnnouncement}</text>
  </box>

  <!-- Layer 3: Flat keyed resizers -->
  {#each solved.resizers as rz (rz.id)}
    {const isActive = $derived(resizer.activeResizerId === rz.id)}
    {const isHoriz = $derived(rz.direction === 'horizontal')}
    <box
      objectName={`resizer-${rz.id}`}
      role="slider"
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
      class={`group absolute flex items-center justify-center bg-transparent ${isHoriz ? 'cursor-col-resize' : 'cursor-row-resize'}`}
      onpointerdown={(ev) => resizer.onResizerDown(ev, rz)}
      onpointermove={(ev) => resizer.onResizerMove(ev, rz)}
      onpointerleave={() => resizer.onResizerLeave(rz)}
      onpointerup={resizer.onResizerUp}
      onpointercancel={resizer.onResizerUp}
      ondblclick={() => resizer.onResizerDoubleClick(rz)}
      onkeydown={(ev) => resizer.onResizerKeyDown(ev, rz)}>
      <Grip direction={rz.direction} span={isHoriz ? rz.h : rz.w} active={isActive} />
      {#if hoverDwell && hoverDwell.kind === 'pane' && hoverDwell.resizerId === rz.id}
        <button
          objectName={`pane-gap-add-${rz.id}`}
          aria-label="Insert pane here"
          x={paneAffordancePos(rz, hoverDwell).x}
          y={paneAffordancePos(rz, hoverDwell).y}
          class="absolute z-[20] flex items-center justify-center w-[18px] h-[18px] rounded-full border border-[var(--hl-accent)] bg-[var(--hl-popover)]"
          onpointerdown={(ev) => ev.stopPropagation?.()}
          onclick={(ev) => {
            ev.stopPropagation?.()
            handleInsertPaneAtGutterClick(rz)
          }}>
          <icon name="plus" class="w-3 h-3 text-[var(--hl-accent)]" />
        </button>
      {/if}
    </box>
  {/each}

  <!-- Layer 3b: Junction handles — one grab resizes both axes where 3+ panes meet -->
  {#each junctions as j (j.id)}
    {const isActive = $derived(resizer.activeJunctionId === j.id)}
    <box
      objectName={`junction-${j.id}`}
      role="button"
      tabindex={0}
      aria-label={`Resize ${j.paneCount} pane junction`}
      x={j.x}
      y={j.y}
      width={j.w}
      height={j.h}
      class="group absolute z-2 flex items-center justify-center bg-transparent cursor-move"
      onpointerdown={(ev) => resizer.onJunctionDown(ev, j)}
      onpointermove={(ev) => resizer.onJunctionMove(ev, j)}
      onpointerup={resizer.onJunctionUp}
      onpointercancel={resizer.onJunctionUp}
      ondblclick={() => resizer.onJunctionDoubleClick(j)}
      onkeydown={(ev) => resizer.onJunctionKeyDown(ev, j)}>
      <box class={`w-1.5 h-1.5 rounded-full bg-[var(--hl-accent)] ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}></box>
    </box>
  {/each}

  <!-- Pane actions menu (⋯ trigger in the tab bar) -->
  {#if menuPane}
    {const mp = $derived(menuPane)}
    {const menuActiveId = $derived(mp ? mp.config.tabs[mp.config.activeTabIndex] : null)}
    {const menu = $derived(paneMenuMetrics(mp))}
    {const canH = $derived(mp ? canSplitRect(mp, 'right', { gap, outerPadding, minPaneW, minPaneH }) : false)}
    {const canV = $derived(mp ? canSplitRect(mp, 'bottom', { gap, outerPadding, minPaneW, minPaneH }) : false)}
    {const paneFullscreen = $derived(paneFullscreenActive(config))}
    {const canUngroup = $derived(canH || canV)}
    {const paneMenuItems = $derived(menuRegistry.resolve('pane.menu', {
      hasPane: Boolean(mp),
      tabCount: mp?.config?.tabs?.length ?? 0,
      isGrouped: mp ? isPaneGrouped(mp.config) : false,
      canH,
      canV,
      canUngroup,
      paneFullscreen,
      isPinOverlay,
      hasUngroupTabs: Boolean(onUngroupTabs),
      hasGroupPane: Boolean(onGroupPane),
      hasPinActiveTab: Boolean(onPinActiveTab),
      hasUnpinActive: Boolean(onUnpinActive),
      hasNewGroupTab: Boolean(onNewGroupTab),
      splitRight: () => { const vid = menuActiveId; menuPaneId = null; handleSplitFromView(vid, 'right') },
      splitDown: () => { const vid = menuActiveId; menuPaneId = null; handleSplitFromView(vid, 'down') },
      ungroup: () => { const pid = mp.id; menuPaneId = null; onUngroupTabs(pid) },
      group: () => { const pid = mp.id; menuPaneId = null; onGroupPane?.(pid) },
      toggleFullscreen: () => { const vid = menuActiveId; menuPaneId = null; togglePaneFullscreenForView(vid) },
      moveLeft: () => { const pid = mp.id; menuPaneId = null; movePaneGroup(pid, -1) },
      moveRight: () => { const pid = mp.id; menuPaneId = null; movePaneGroup(pid, 1) },
      newTab: () => { const pc = mp.config; menuPaneId = null; handleAddTabClick(pc) },
      pin: () => { const pid = mp.id; const vid = menuActiveId; menuPaneId = null; onPinActiveTab(pid, vid) },
      unpin: () => { const pid = mp.id; const vid = menuActiveId; menuPaneId = null; onUnpinActive(pid, vid) },
      newGroup: () => handleNewGroupTabClick(mp),
      closePane: () => handleClosePaneClick(mp)
    }).items)}
    <PopupMenu
      portal={false}
      objectName="pane-menu"
      x={menu.x}
      y={menu.y}
      width={menu.width}
      items={paneMenuItems}
      glass={isGlass}
      borderClass={isGlass ? `border-[${HL_GLASS.borderHover}]` : 'border-[var(--hl-frame)]/65'}
      hoverClass={isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}
      separatorClass={isGlass ? `bg-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-frame)]/35'} />
  {/if}

  <!-- Layer 4: Closing tab exit clones (stage-level overlay survives pane removal), drop ghost, floating drag chip -->
  {#each tabExitClones as c (c.key)}
    {const ce = $derived(c.eased ?? 0)}
    <box
      objectName={`tab-exit-clone-${c.tabId}`}
      x={c.stageX}
      y={c.stageY}
      width={c.w}
      height={c.h}
      class={`absolute z-[4] pointer-events-none flex flex-row items-center px-2 rounded border ${isGlass ? (c.wasActive ? `bg-[${HL_GLASS.tabActiveBg}] ${wellBorder}` : `bg-[${HL_GLASS.layer3muted}] border-[${HL_GLASS.borderSubtle}]`) : (c.wasActive ? `bg-[var(--hl-tab-active-bg)] ${wellBorder}` : 'bg-[var(--hl-layer3muted)] border-[var(--hl-frame)]/35')} opacity-${Math.round((1 - ce) * 100)} zoom-[${(1 - TAB_CLOSE_SCALE_DELTA * ce).toFixed(3)}]`}>
      <text class={`text-[11px] font-medium ${c.wasActive ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)]'}`}>{c.title}</text>
    </box>
  {/each}

  {#if dropGhost.pos && dropGhost.meta && dropGhost.opacity > 0.01}
    <box
      objectName={dropGhost.meta.external ? 'external-drop-ghost' : 'drop-ghost'}
      x={dropGhost.pos.x}
      y={dropGhost.pos.y}
      width={dropGhost.pos.w}
      height={dropGhost.pos.h}
      style:opacity={dropGhost.opacity}
      class={`absolute pointer-events-none ${dropGhost.meta.kind === 'tabbar' ? 'bg-[var(--hl-accent)] rounded-sm' : dropGhost.meta.blocked ? 'rounded border border-[var(--hl-tone-danger)] bg-[var(--hl-tone-danger)]/16' : 'rounded border border-[var(--hl-accent)] bg-[var(--hl-accent)]/16'}`} />
  {/if}

  {#if dragState && dragState.active}
    <box
      {@attach attachDragChip}
      objectName="drag-chip"
      x={dragState.px - dragState.grabOffsetX}
      y={dragState.py - dragState.grabOffsetY}
      class={`absolute pointer-events-none rounded border px-2 py-1 opacity-95 ${isGlass ? `border-[${HL_GLASS.borderHover}] bg-[${HL_GLASS.tabActiveBg}]` : 'border-[var(--hl-frame)]/65 bg-[var(--hl-tab-active-bg)]'}`}>
      <text class="text-[11px] font-medium text-[var(--hl-fg)]">{resolveViewTitle(viewTitles, dragState.activeTabId)}</text>
    </box>
  {/if}

  {#if benchMode}
    <button
      objectName="bench-step"
      aria-label="Benchmark step"
      class="absolute w-px h-px opacity-0"
      x={0}
      y={0}
      width={1}
      height={1}
      onclick={runBenchStep}>
    </button>
    <text objectName="bench-stats" class="absolute opacity-0" x={0} y={0}>
      {`moved=${benchMoved} ratioRange=${benchMinR.toFixed(4)}..${benchMaxR.toFixed(4)}`}
    </text>
  {/if}
</box>
