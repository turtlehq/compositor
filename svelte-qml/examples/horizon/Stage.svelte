<script>
  import { untrack } from 'svelte'
  import {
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
  import { PRESS_ICON_MOTION } from '../../src/bits/mount-motion.js'
  import { onMotionChange, prefersReducedMotion } from '../../src/theme/motion.js'
  import { tick as hapticTick } from '../../src/haptics.js'
  import { classifyWheel, retargetDestination, sampleWheelScroll, wheelDurationMs, wheelShouldHandle } from './scroll-motion.js'
  import { curveByName, shouldSnapLayout } from './group-motion.js'
  import { easeTab, formulaSheetRevision, subscribeFormulaSheet } from './formula-sheet.js'
  import {
    resolveTabMotion,
    createTabSlideTrack,
    tabEnterFrame,
    tabFlipFrame,
    tabCloseFrame,
    retireFrame,
    TAB_FLIP_THRESHOLD_PX,
    TAB_CLOSE_CLEANUP_GRACE_MS,
    TAB_PILL_FOLLOW_GRACE_MS,
    TAB_CLOSE_SCALE_DELTA,
    TAB_ENTER_SCALE,
    TAB_ENTER_OFFSET_PX,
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
  } from './tab-motion.js'
  import {
    applySplitRatio,
    canSplitRect,
    collectTabViewIds,
    commitDropHover,
    computeDropHover,
    computeLayoutRects,
    ensureTabGroupIds,
    isPaneGrouped,
    equalizeSplitRatio,
    inferPaneEntrySide,
    nudgeSplitRatio,
    PANE_KEYBOARD_NUDGE_STEP,
    pointerToSplitRatio,
    resolveEffectiveMotion,
    toggleMaximizedView,
  } from '../../src/vendor/horizon-core.js'
  import {
    computeClippedReflowBox,
    computePaneEntryFromRect,
    computeShakeOffset,
    computeTabFlipDeltas,
    contentRectForPane,
    createSpringRectState,
    GHOST_LERP_SPEED,
    lerpRect,
    resolveAnimationLeaf,
    springParamsForCurve,
    stepSpringRect,
  } from '../../src/vendor/formula-motion.js'
  import ViewCard from './ViewCard.svelte'
  import ViewSidebar from './ViewSidebar.svelte'
  import ViewToolbar from './ViewToolbar.svelte'
  import {
    activeTabIdForPane,
    hasChromeForPane,
    sidebarLayout,
    sidebarOpenKey,
    sidebarSpecsForPane,
    toolbarForPane,
    toolbarHeightForPane
  } from './toolbars.js'
  import { groupDragPayload, isInvalidGroupTarget, moveGroupInConfig } from './group-drag.js'
  import { effectivePaneRoot, paneFullscreenActive } from './pane-fullscreen.js'
  import GroupContent from './GroupContent.svelte'
  import { HL, HL_GLASS, HORIZON_METRICS, MOTION } from './palette.js'
  import {
    applyJunctionResize,
    computeResizeJunctions,
    equalizeJunction,
    nudgeJunction
  } from './junctions.js'
  import {
    canInsertPaneAtGutter,
    INSERT_DWELL_MS,
    tabGapInsertion,
    withinDwellSlop
  } from './insert-affordance.js'

  const DRAG_THRESHOLD_PX = 4
  const PANE_MENU_WIDTH = 232

  let {
    config = $bindable(),
    viewTitles = {},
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
    onStageReady,
    onFocusView,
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
  const nowMs = () => (clock && typeof clock.now === 'function' ? clock.now() : Date.now())
  const requestFrame = (cb) =>
    clock && typeof clock.requestAnimationFrame === 'function'
      ? clock.requestAnimationFrame(cb)
      : requestAnimationFrame(cb)
  const cancelFrame = (id) =>
    clock && typeof clock.cancelAnimationFrame === 'function'
      ? clock.cancelAnimationFrame(id)
      : cancelAnimationFrame(id)
  const clockSetTimeout = (fn, ms) =>
    clock && typeof clock.setTimeout === 'function' ? clock.setTimeout(fn, ms) : setTimeout(fn, ms)
  const clockClearTimeout = (id) =>
    clock && typeof clock.clearTimeout === 'function' ? clock.clearTimeout(id) : clearTimeout(id)

  let stageNode = null
  let stageSize = $state({ width: 1024, height: 620 })
  let activeResizerId = $state(null)
  let resizeState = null
  let activeJunctionId = $state(null)
  let junctionState = null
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
  const groupNodeRegistry = { tabStripNodes, tabNodes }

  // Tab-strip overflow: paneId -> { scrollX, leftCount, rightCount, viewportW, contentW, maxScroll, tabs }
  const TAB_COUNTER_PAD = 42
  let overflowByPane = $state(new Map())
  let pendingRevealPanes = new Set()
  let overflowBootstrapped = false

  $effect(() => {
    // Rebuild the edge-fade gradient only when overflow side / viewport width changes.
    overflowByPane
    untrack(() => updateFadeMasks())
  })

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
  let ghostRaf = 0
  let pillRaf = 0
  let flipRaf = 0
  let shakeRaf = 0
  let scrollRaf = 0
  let enterRaf = 0
  let closeRaf = 0
  let retireRaf = 0
  let pillFollowUntil = 0
  let toolbarRaf = 0
  let toolbarInitialized = false
  // Pane id -> animated chrome presence { progress, from, to, startedAt, durationMs, curveName, toolbar, leftSidebar, rightSidebar, toolbarHeight }
  let toolbarPresence = $state(new Map())
  let tabbarRaf = 0
  let tabbarInitialized = false
  // Pane id -> animated tab-bar presence { progress, from, to, startedAt, durationMs, curveName, baseHeight }
  let tabbarPresence = $state(new Map())
  let sidebarRaf = 0
  let sidebarInitialized = false
  // paneId:side -> animated sidebar presence { progress, from, to, descriptor }
  let sidebarPresence = $state(new Map())
  // paneId:viewId:side -> open override
  let sidebarOpenState = $state(new Map())
  // Nested GroupContent panes share their open flags with the stage so leaf
  // view hosts are placed beside open sidebar cards.
  let groupSidebarOpen = $state(new Map())
  // groupId:paneId:side -> animated sidebar presence emitted by GroupContent
  let groupSidebarPresence = $state(new Map())
  const tabWheelPending = new Map()
  const pendingTimers = new Set()
  const livePaneSprings = new Map() // paneId -> SpringRectState
  const liveViewSprings = new Map() // viewId -> SpringRectState
  const pillTweens = new Map() // paneId -> { from, startedAt }

  let reflowPanes = $state(new Map()) // paneId -> ClippedReflowBox
  let reflowViews = $state(new Map()) // viewId -> ClippedReflowBox
  let enteringPanes = $state(new Set()) // paneId -> opacity-0 on frame 0 for slidefade
  let retiringGhosts = $state([]) // [{ key, paneId, x, y, w, h, title, exiting }]
  let tabExitClones = $state([]) // [{ key, tabId, paneId, x, y, w, h, stageX, stageY, title, wasActive, eased }]
  let ghostPos = $state(null) // Rect | null
  let ghostLastTs = 0
  let shakeState = $state(null) // { paneId, dx } | null

  // Active tab pill rects in tabbar-local coords: paneId -> Rect
  let pillRects = $state(new Map())
  // Sibling tab FLIP horizontal offsets (px): "paneId:tabId" -> number
  let tabFlipDx = $state(new Map())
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
  let suppressPillGlide = false

  function clearDwellTimer() {
    if (!dwellTimerId) return
    clockClearTimeout(dwellTimerId)
    pendingTimers.delete(dwellTimerId)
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
    id = clockSetTimeout(() => {
      pendingTimers.delete(id)
      if (dwellTimerId === id) dwellTimerId = 0
      if (dwellPending !== entry) return
      if (resizeState || junctionState || dragState?.active) {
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
    pendingTimers.add(id)
  }

  function scheduleTimer(fn, ms) {
    const id = clockSetTimeout(() => {
      pendingTimers.delete(id)
      fn()
    }, ms)
    pendingTimers.add(id)
    return id
  }

  function stopAllAnimations() {
    disarmDwell()
    if (reflowRaf) {
      cancelFrame(reflowRaf)
      reflowRaf = 0
    }
    if (ghostRaf) {
      cancelFrame(ghostRaf)
      ghostRaf = 0
    }
    if (pillRaf) {
      cancelFrame(pillRaf)
      pillRaf = 0
    }
    if (flipRaf) {
      cancelFrame(flipRaf)
      flipRaf = 0
    }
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
    if (toolbarRaf) {
      cancelFrame(toolbarRaf)
      toolbarRaf = 0
    }
    if (tabbarRaf) {
      cancelFrame(tabbarRaf)
      tabbarRaf = 0
    }
    if (sidebarRaf) {
      cancelFrame(sidebarRaf)
      sidebarRaf = 0
    }
    reflowLastTs = 0
    livePaneSprings.clear()
    liveViewSprings.clear()
    pillTweens.clear()
    for (const id of [...pendingTimers]) clockClearTimeout(id)
    pendingTimers.clear()
    reflowPanes = new Map()
    reflowViews = new Map()
    enteringPanes = new Set()
    retiringGhosts = []
    tabExitClones = []
    tabFlipDx = new Map()
    enteringTabs = new Map()
    tabSlideTrack.stop()
    pillFollowUntil = 0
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
          ghostPos = { ...dragState.hover.ghostRect }
        }
        snapAllActivePills()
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
        suppressPillGlide = true
        if (snapWidth) tabFlipDx = new Map()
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

  // True alpha-edge fade for the tab strip via a MultiEffect gradient mask
  // (same stops as the mockup mask-image: 0 / 24 / 42 / 58 px).
  const fadeMaskNodes = new Map()
  const fadeMaskEffects = new Map()

  function attachTabFadeMask(paneId) {
    return (node) => {
      fadeMaskNodes.set(paneId, node)
      return () => {
        if (fadeMaskNodes.get(paneId) === node) {
          fadeMaskNodes.delete(paneId)
          disposeFadeMask(paneId)
        }
      }
    }
  }

  function disposeFadeMask(paneId) {
    const entry = fadeMaskEffects.get(paneId)
    if (!entry) return
    fadeMaskEffects.delete(paneId)
    try {
      if (entry.node?.item) {
        entry.node.item.layer.effect = null
        entry.node.item.layer.enabled = false
      }
      entry.comp?.destroy?.()
    } catch {}
  }

  function maskAlphaColor(a) {
    const h = Math.round(Math.max(0, Math.min(1, a)) * 255)
      .toString(16)
      .padStart(2, '0')
    return `#${h}ffffff`
  }

  function updateFadeMasks() {
    for (const [paneId, node] of fadeMaskNodes) {
      const item = node?.item
      if (!item) continue
      const ov = overflowByPane.get(paneId)
      const w = item.width || 0
      const h = item.height || 0
      if (!ov || w <= 1 || h <= 1 || (ov.leftCount === 0 && ov.rightCount === 0)) {
        disposeFadeMask(paneId)
        continue
      }
      const fadeL = ov.leftCount > 0
      const fadeR = ov.rightCount > 0
      const key = `${Math.round(w)}x${Math.round(h)}:${fadeL ? 1 : 0}${fadeR ? 1 : 0}`
      const existing = fadeMaskEffects.get(paneId)
      if (existing && existing.key === key) continue
      const F = 58
      const stops = []
      if (fadeL) {
        stops.push([0, 0])
        stops.push([Math.min(24, w), 0.14])
        stops.push([Math.min(42, w), 0.62])
        stops.push([Math.min(F, w), 1])
      } else {
        stops.push([0, 1])
      }
      if (fadeR) {
        stops.push([Math.max(w - F, 0), 1])
        stops.push([Math.max(w - 42, 0), 0.62])
        stops.push([Math.max(w - 24, 0), 0.14])
        stops.push([w, 0])
      } else {
        stops.push([w, 1])
      }
      stops.sort((a, b) => a[0] - b[0])
      const merged = []
      for (let i = 0; i < stops.length; i++) {
        const pos = Math.max(0, Math.min(1, stops[i][0] / Math.max(1, w)))
        if (merged.length && Math.abs(merged[merged.length - 1][0] - pos) < 0.0001) {
          merged[merged.length - 1] = [pos, stops[i][1]]
        } else {
          merged.push([pos, stops[i][1]])
        }
      }
      if (merged.length < 2) continue
      const stopStr = merged
        .map(([p, a]) => `GradientStop { position: ${p.toFixed(4)}; color: "${maskAlphaColor(a)}" }`)
        .join('\n')
      const rw = Math.round(w)
      const rh = Math.round(h)
      const qml = `import QtQuick
import QtQuick.Effects
Component {
  MultiEffect {
    maskEnabled: true
    maskThresholdMin: 0.5
    maskSpreadAtMin: 1.0
    maskSource: ShaderEffectSource {
      hideSource: true
      live: true
      width: ${rw}
      height: ${rh}
      sourceItem: Rectangle {
        width: ${rw}
        height: ${rh}
        gradient: Gradient {
          orientation: Gradient.Horizontal
          ${stopStr}
        }
      }
    }
  }
}`
      try {
        const comp = Qt.createQmlObject(qml, item, `horizon-tab-fade-${paneId}`)
        if (existing) disposeFadeMask(paneId)
        item.layer.enabled = true
        item.layer.effect = comp
        fadeMaskEffects.set(paneId, { key, comp, node })
      } catch (err) {
        console.warn('horizon tab fade mask unavailable:', err?.message ?? err)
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
        walkGroup(tid, contentRect(sp), [], sp.id, tid === activeId, new Set())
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

  // Per-view horizontal offsets (px) for in-flight window-tab slides.
  // Contract §2: only the outgoing host moves; the incoming host stays at rest underneath.
  const tabSlideViews = $derived.by(() => {
    const out = new Map()
    if (tabSlides.size === 0) return out
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const slide = tabSlides.get(pane.id)
      if (!slide) continue
      const activeId = pane.config.tabs[pane.config.activeTabIndex]
      if (activeId !== slide.toViewId) continue
      if (pane.config.tabs.indexOf(slide.fromViewId) === -1) continue
      out.set(slide.fromViewId, { dx: Math.round(slide.outgoingPx * 1000) / 1000, outgoing: true })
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
        out.set(viewId, { dx: Math.round(slide.outgoingPx * 1000) / 1000, outgoing: true })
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
      slides.forEach((_slide, viewId) => {
        if (!groupLayouts[viewId]) return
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
      walk(activeId, contentRect(sp), sp.id, [], new Set())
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
    const tabH = animatedTabbarHeight(mp)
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

  function viewTitle(id) {
    return viewTitles[id] ?? id
  }

  function viewIcon(id) {
    return viewIcons[id] ?? 'file'
  }

  function viewFavicon(id) {
    return viewFavicons[id] ?? ''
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

  function chromeRowForPane(pane) {
    const id = activeTabIdForPane(pane)
    const sideSpec = sidebarSpecsForPane(pane, viewSidebars)
    return {
      viewId: id,
      toolbar: id && viewToolbars ? (viewToolbars[id] ?? null) : null,
      leftSidebar: sideSpec.left,
      rightSidebar: sideSpec.right,
    }
  }

  function animatedToolbarHeight(pane) {
    const entry = toolbarPresence.get(pane.id)
    if (entry) return Math.max(0, entry.toolbarHeight * Math.max(0, Math.min(1, entry.progress)))
    return toolbarHeightForPane(pane, viewToolbars, toolbarHeight, viewSidebars)
  }

  function animatedTabbarMetrics(pane) {
    const entry = tabbarPresence.get(pane.id)
    if (entry) {
      const progress = Math.max(0, Math.min(1, entry.progress))
      return { height: Math.max(0, entry.baseHeight * progress), progress }
    }
    const active = Number(tabBarHeight) > 0 && isPaneGrouped(pane?.config)
    return { height: active ? Number(tabBarHeight) : 0, progress: active ? 1 : 0 }
  }

  function animatedTabbarHeight(pane) {
    return animatedTabbarMetrics(pane).height
  }

  function contentOptsForPane(pane) {
    return {
      panePadding,
      borderWidth,
      tabBarHeight: animatedTabbarHeight(pane),
      headerGap,
      toolbarHeight: animatedToolbarHeight(pane),
      toolbarSide: 'top',
    }
  }

  function isPaneSidebarOpen(pane, side) {
    const row = chromeRowForPane(pane)
    const desc = side === 'left' ? row.leftSidebar : row.rightSidebar
    if (!row.viewId || !desc) return false
    const key = sidebarOpenKey(pane.id, row.viewId, side, 'root:')
    return sidebarOpenState.has(key) ? Boolean(sidebarOpenState.get(key)) : Boolean(desc.defaultOpen)
  }

  function togglePaneSidebar(pane, side) {
    const row = chromeRowForPane(pane)
    const desc = side === 'left' ? row.leftSidebar : row.rightSidebar
    if (!row.viewId || !desc) return
    const key = sidebarOpenKey(pane.id, row.viewId, side, 'root:')
    const current = sidebarOpenState.has(key) ? Boolean(sidebarOpenState.get(key)) : Boolean(desc.defaultOpen)
    const next = !current
    const map = new Map(sidebarOpenState)
    map.set(key, next)
    sidebarOpenState = map
    onSidebarToggle?.(row.viewId, side, next, pane.id)
  }

  function animatedSidebarDescriptor(pane, side) {
    const key = `${pane.id}:${side}`
    const entry = sidebarPresence.get(key)
    if (entry) {
      if (entry.progress <= 0.001) return null
      return { ...entry.descriptor, progress: entry.progress }
    }
    const row = chromeRowForPane(pane)
    const desc = side === 'left' ? row.leftSidebar : row.rightSidebar
    if (!desc) return null
    return isPaneSidebarOpen(pane, side) ? { ...desc, progress: 1 } : null
  }

  function openSidebarSpecsForPane(pane) {
    return {
      left: animatedSidebarDescriptor(pane, 'left'),
      right: animatedSidebarDescriptor(pane, 'right'),
    }
  }

  function sidebarRectsForPane(pane) {
    const base = contentRectForPane(pane, contentOptsForPane(pane))
    const specs = openSidebarSpecsForPane(pane)
    const layout = sidebarLayout(base, specs, gap)
    return { ...layout, left: specs.left, right: specs.right }
  }

  function contentRect(pane) {
    return sidebarRectsForPane(pane).content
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
    const base = contentRectForPane(pane, contentOptsForPane(pane))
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

  function reconcileToolbarPresence(panes, { durationMs, curveName, snap }) {
    const now = nowMs()
    const next = new Map()
    const seen = new Set()
    let animating = false
    const rowFor = (pane) => chromeRowForPane(pane)
    for (let i = 0; i < panes.length; i++) {
      const pane = panes[i]
      seen.add(pane.id)
      const row = rowFor(pane)
      const present = Number(toolbarHeight) > 0 && hasChromeForPane(pane, viewToolbars, viewSidebars)
      const baseHeight = Number(toolbarHeight) > 0 ? Number(toolbarHeight) : HORIZON_METRICS.toolbarHeight
      const prev = toolbarPresence.get(pane.id)
      if (!toolbarInitialized || !prev) {
        if (present) {
          next.set(pane.id, {
            progress: 1,
            from: 1,
            to: 1,
            startedAt: now,
            durationMs: 0,
            curveName,
            toolbar: row.toolbar,
            leftSidebar: row.leftSidebar,
            rightSidebar: row.rightSidebar,
            toolbarHeight: baseHeight,
          })
        }
        continue
      }
      if (present) {
        if (prev.to === 1) {
          next.set(pane.id, {
            ...prev,
            toolbar: row.toolbar,
            leftSidebar: row.leftSidebar,
            rightSidebar: row.rightSidebar,
            toolbarHeight: baseHeight,
          })
        } else if (snap) {
          next.set(pane.id, {
            ...prev,
            progress: 1,
            from: 1,
            to: 1,
            startedAt: now,
            durationMs: 0,
            toolbar: row.toolbar,
            leftSidebar: row.leftSidebar,
            rightSidebar: row.rightSidebar,
            toolbarHeight: baseHeight,
          })
        } else {
          animating = true
          next.set(pane.id, {
            ...prev,
            from: Math.max(0, Math.min(1, prev.progress)),
            to: 1,
            startedAt: now,
            durationMs,
            curveName,
            toolbar: row.toolbar,
            leftSidebar: row.leftSidebar,
            rightSidebar: row.rightSidebar,
            toolbarHeight: baseHeight,
          })
        }
      } else {
        if (prev.to === 0) {
          if (snap) continue
          next.set(pane.id, prev)
          if (prev.progress > 0) animating = true
        } else if (prev.progress > 0 && !snap) {
          animating = true
          next.set(pane.id, {
            ...prev,
            from: Math.max(0, Math.min(1, prev.progress)),
            to: 0,
            startedAt: now,
            durationMs,
            curveName,
          })
        }
      }
    }
    toolbarInitialized = true
    toolbarPresence = next
    if (animating && !toolbarRaf) toolbarRaf = requestFrame(stepToolbarPresence)
  }

  function stepToolbarPresence() {
    toolbarRaf = 0
    if (toolbarPresence.size === 0) return
    const now = nowMs()
    const next = new Map()
    let animating = false
    toolbarPresence.forEach((entry, paneId) => {
      if (entry.from === entry.to || entry.durationMs <= 0) {
        if (entry.to === 0) {
          if (entry.durationMs > 0) next.set(paneId, { ...entry, progress: 0, from: 0 })
          return
        }
        next.set(paneId, { ...entry, progress: entry.to, from: entry.to })
        return
      }
      const raw = Math.max(0, Math.min(1, (now - entry.startedAt) / entry.durationMs))
      if (raw >= 1) {
        if (entry.to === 0) {
          next.set(paneId, { ...entry, progress: 0, from: 0 })
          return
        }
        next.set(paneId, { ...entry, progress: entry.to, from: entry.to })
        return
      }
      const eased = curveByName(entry.curveName)(raw)
      const progress = entry.from + (entry.to - entry.from) * eased
      animating = true
      next.set(paneId, { ...entry, progress })
    })
    toolbarPresence = next
    if (animating) toolbarRaf = requestFrame(stepToolbarPresence)
  }

  function reconcileTabbarPresence(panes, { durationMs, curveName, snap }) {
    const now = nowMs()
    const next = new Map()
    let animating = false
    const activeHeight = Number(tabBarHeight) > 0 ? Number(tabBarHeight) : 0
    for (let i = 0; i < panes.length; i++) {
      const pane = panes[i]
      const present = activeHeight > 0 && isPaneGrouped(pane.config)
      const prev = tabbarPresence.get(pane.id)
      const baseHeight = present ? activeHeight : prev?.baseHeight ?? (activeHeight || HORIZON_METRICS.tabBarHeight)
      if (!tabbarInitialized || !prev) {
        if (present) {
          next.set(pane.id, { progress: 1, from: 1, to: 1, startedAt: now, durationMs: 0, curveName, baseHeight })
        } else if (!snap) {
          // Keep a zero-progress entry so a later show can animate open.
          next.set(pane.id, { progress: 0, from: 0, to: 0, startedAt: now, durationMs: 0, curveName, baseHeight })
        }
        continue
      }
      if (present) {
        if (prev.to === 1) {
          next.set(pane.id, { ...prev, baseHeight })
        } else if (snap) {
          next.set(pane.id, { ...prev, progress: 1, from: 1, to: 1, startedAt: now, durationMs: 0, baseHeight })
        } else {
          animating = true
          next.set(pane.id, {
            ...prev,
            from: Math.max(0, Math.min(1, prev.progress)),
            to: 1,
            startedAt: now,
            durationMs,
            curveName,
            baseHeight,
          })
        }
      } else if (prev.to === 0) {
        if (snap) continue
        next.set(pane.id, { ...prev, baseHeight })
        if (prev.progress > 0) animating = true
      } else if (snap) {
        // Snap-hide: drop the presence entry and unmount the bar immediately.
      } else if (prev.progress > 0) {
        animating = true
        next.set(pane.id, {
          ...prev,
          from: Math.max(0, Math.min(1, prev.progress)),
          to: 0,
          startedAt: now,
          durationMs,
          curveName,
          baseHeight,
        })
      } else {
        next.set(pane.id, { ...prev, baseHeight })
      }
    }
    tabbarInitialized = true
    tabbarPresence = next
    if (animating && !tabbarRaf) tabbarRaf = requestFrame(stepTabbarPresence)
  }

  function stepTabbarPresence() {
    tabbarRaf = 0
    if (tabbarPresence.size === 0) return
    const now = nowMs()
    const next = new Map()
    let animating = false
    tabbarPresence.forEach((entry, paneId) => {
      if (entry.from === entry.to || entry.durationMs <= 0) {
        next.set(paneId, { ...entry, progress: entry.to, from: entry.to })
        return
      }
      const raw = Math.max(0, Math.min(1, (now - entry.startedAt) / entry.durationMs))
      if (raw >= 1) {
        next.set(paneId, { ...entry, progress: entry.to, from: entry.to })
        return
      }
      const eased = curveByName(entry.curveName)(raw)
      const progress = entry.from + (entry.to - entry.from) * eased
      animating = true
      next.set(paneId, { ...entry, progress })
    })
    tabbarPresence = next
    if (animating) tabbarRaf = requestFrame(stepTabbarPresence)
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
    untrack(() => {
      reconcileToolbarPresence(panes, { durationMs, curveName, snap })
      reconcileTabbarPresence(panes, { durationMs, curveName, snap })
    })
  })

  function reconcileSidebarPresence(panes, { durationMs, curveName, snap }) {
    const now = nowMs()
    const next = new Map()
    let animating = false
    const sides = ['left', 'right']
    for (let i = 0; i < panes.length; i++) {
      const pane = panes[i]
      const row = chromeRowForPane(pane)
      for (let s = 0; s < 2; s++) {
        const side = sides[s]
        const desc = side === 'left' ? row.leftSidebar : row.rightSidebar
        const open = Boolean(row.viewId && desc && isPaneSidebarOpen(pane, side))
        const key = `${pane.id}:${side}`
        const prev = sidebarPresence.get(key)
        if (!sidebarInitialized) {
          if (open) next.set(key, { progress: 1, from: 1, to: 1, startedAt: now, durationMs: 0, curveName, descriptor: desc })
          continue
        }
        if (open) {
          if (!prev) {
            if (snap) {
              next.set(key, { progress: 1, from: 1, to: 1, startedAt: now, durationMs: 0, curveName, descriptor: desc })
            } else {
              animating = true
              next.set(key, { progress: 0, from: 0, to: 1, startedAt: now, durationMs, curveName, descriptor: desc })
            }
          } else if (prev.to === 1) {
            next.set(key, { ...prev, descriptor: desc })
            if (prev.progress < 1 && prev.from !== prev.to) animating = true
          } else if (snap) {
            next.set(key, { ...prev, progress: 1, from: 1, to: 1, startedAt: now, durationMs: 0, curveName, descriptor: desc })
          } else {
            animating = true
            next.set(key, {
              ...prev,
              from: Math.max(0, Math.min(1, prev.progress)),
              to: 1,
              startedAt: now,
              durationMs,
              curveName,
              descriptor: desc,
            })
          }
        } else if (prev) {
          if (prev.to === 0) {
            if (!snap) {
              next.set(key, prev)
              if (prev.progress > 0 && prev.from !== prev.to) animating = true
            }
          } else if (snap) {
            // Drop the card immediately.
          } else if (prev.progress > 0) {
            animating = true
            next.set(key, {
              ...prev,
              from: Math.max(0, Math.min(1, prev.progress)),
              to: 0,
              startedAt: now,
              durationMs,
              curveName,
            })
          }
        }
      }
    }
    sidebarInitialized = true
    const presenceChanged = next.size !== 0 || sidebarPresence.size !== 0
    if (presenceChanged) sidebarPresence = next
    if (animating && !sidebarRaf) sidebarRaf = requestFrame(stepSidebarPresence)
  }

  function stepSidebarPresence() {
    sidebarRaf = 0
    if (sidebarPresence.size === 0) return
    const now = nowMs()
    const next = new Map()
    let animating = false
    sidebarPresence.forEach((entry, key) => {
      if (entry.from === entry.to || entry.durationMs <= 0) {
        if (entry.to === 0) return
        next.set(key, { ...entry, progress: entry.to, from: entry.to })
        return
      }
      const raw = Math.max(0, Math.min(1, (now - entry.startedAt) / entry.durationMs))
      if (raw >= 1) {
        if (entry.to === 0) return
        next.set(key, { ...entry, progress: entry.to, from: entry.to })
        return
      }
      const eased = curveByName(entry.curveName)(raw)
      const progress = entry.from + (entry.to - entry.from) * eased
      animating = true
      next.set(key, { ...entry, progress })
    })
    sidebarPresence = next
    if (animating) sidebarRaf = requestFrame(stepSidebarPresence)
  }

  $effect(() => {
    const panes = solved.paneList
    const durationMs = Number.isFinite(Number(motionCfg.tabGeometryMs)) ? Math.max(0, Number(motionCfg.tabGeometryMs)) : MOTION.tabGeometryMs
    const curveName = motionCfg.tabCurve
    const snap = effectiveMotion !== 'full' || systemReduced || durationMs <= 0
    viewSidebars
    sidebarOpenState
    untrack(() => reconcileSidebarPresence(panes, { durationMs, curveName, snap }))
  })

  // The L3 body card surface. Used by the resting pane well and by the
  // outgoing/incoming cards while a window-tab slide is in flight.
  function wellSurfaceClass(focused) {
    return `rounded border ${wellBorder} ${isGlass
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
          title: viewTitle(tid),
        })
      }
    }
    return out
  }

  function measureActiveTabLocalRect(pane) {
    const activeId = pane.config.tabs[pane.config.activeTabIndex]
    if (!activeId) return null
    const stripNode = tabStripNodes.get(pane.id)
    const tn = tabNodes.get(pane.id + ':' + activeId)
    if (!stripNode || !tn) return null
    const sr = getRect(stripNode)
    const tr = getRect(tn)
    if (tr.width <= 0 || tr.height <= 0) return null
    const scrollX = overflowByPane.get(pane.id)?.scrollX ?? 0
    return {
      x: tr.x - sr.x - scrollX,
      y: 0,
      w: tr.width,
      h: animatedTabbarHeight(pane),
    }
  }

  // ── Tab-strip overflow: measure, fade, counters, and scroll-into-view ──
  function measurePaneTabLayout(pane) {
    const vpNode = tabViewportNodes.get(pane.id)
    if (!vpNode) return null
    const vpRect = getRect(vpNode)
    const viewportW = vpRect.width
    if (viewportW <= 0) return null
    const tabs = []
    let x = 0
    for (let i = 0; i < pane.config.tabs.length; i++) {
      const tid = pane.config.tabs[i]
      const tn = tabNodes.get(pane.id + ':' + tid)
      if (!tn) continue
      const w = getRect(tn).width
      if (w <= 0) continue
      tabs.push({ id: tid, left: x, right: x + w, w })
      x += w + HORIZON_METRICS.tabGap
    }
    const contentW = tabs.length > 0 ? tabs[tabs.length - 1].right : 0
    return { viewportW, contentW, tabs, maxScroll: Math.max(0, contentW - viewportW) }
  }

  function overflowCountsFor(tabs, viewportW, scrollX) {
    let left = 0
    let right = 0
    for (let i = 0; i < tabs.length; i++) {
      const t = tabs[i]
      if (t.left < scrollX - 1) left++
      if (t.right > scrollX + viewportW + 1) right++
    }
    return { left, right }
  }

  function computeRevealScroll(pane, m, scrollX) {
    const active = m.tabs[pane.config.activeTabIndex]
    if (!active) return scrollX
    const counts = overflowCountsFor(m.tabs, m.viewportW, scrollX)
    const padL = counts.left > 0 ? TAB_COUNTER_PAD : 0
    const padR = counts.right > 0 ? TAB_COUNTER_PAD : 0
    const viewLeft = scrollX + padL
    const viewRight = scrollX + m.viewportW - padR
    let next = scrollX
    if (active.left < viewLeft) next = active.left - padL
    else if (active.right > viewRight) next = active.right - m.viewportW + padR
    return Math.max(0, Math.min(m.maxScroll, next))
  }

  function refreshOverflow(revealIds) {
    if (!config?.root) return
    let next = overflowByPane
    const seen = new Set()
    const revealAnims = []
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const m = measurePaneTabLayout(pane)
      if (!m) continue
      seen.add(pane.id)
      const prev = overflowByPane.get(pane.id)
      let scrollX = prev ? prev.scrollX : 0
      scrollX = Math.max(0, Math.min(m.maxScroll, scrollX))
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
    const pill = pillRects.get(paneId)
    if (!at || !pill) return
    const nx = at.left - scrollX
    if (Math.abs(pill.x - nx) < 0.25 && Math.abs(pill.w - at.w) < 0.25) return
    const next = new Map(pillRects)
    next.set(paneId, { x: nx, y: 0, w: at.w, h: animatedTabbarHeight(pane) })
    pillRects = next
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

  function scrollTabsStep(pane, dir) {
    const entry = overflowByPane.get(pane.id)
    if (!entry) return
    const padL = entry.leftCount > 0 ? TAB_COUNTER_PAD : 0
    const padR = entry.rightCount > 0 ? TAB_COUNTER_PAD : 0
    let target = entry.scrollX
    if (dir > 0) {
      const viewRight = entry.scrollX + entry.viewportW - padR
      for (let i = 0; i < entry.tabs.length; i++) {
        const t = entry.tabs[i]
        if (t.right > viewRight + 1) {
          target = entry.scrollX + (t.right - viewRight)
          break
        }
      }
    } else {
      const viewLeft = entry.scrollX + padL
      for (let i = entry.tabs.length - 1; i >= 0; i--) {
        const t = entry.tabs[i]
        if (t.left < viewLeft - 1) {
          target = entry.scrollX + (t.left - viewLeft)
          break
        }
      }
    }
    animatePaneScroll(pane.id, target)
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
      paneTitles.set(p.id, activeId ? viewTitle(activeId) : p.id)
      if (activeId) {
        const liveV = liveViewSprings.get(activeId)
        views.set(activeId, liveV ? { x: liveV.x, y: liveV.y, w: liveV.w, h: liveV.h } : contentRect(p))
      }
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
      activeKeys,
    }
  }

  function captureBefore(cause = 'pointer') {
    pendingBefore = snapshotState(cause)
  }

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

  function togglePaneFullscreenForView(viewId) {
    if (!config?.root || !viewId) return
    captureBefore('pointer')
    config = toggleMaximizedView(config, viewId, 'pane')
    bumpConfig()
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

  function switchFocusedTab(delta) {
    const pane = focusedPaneConfig()
    if (!pane) return
    const len = pane.config.tabs.length
    if (len < 2) return
    const next = (pane.config.activeTabIndex + delta + len) % len
    activateTab(pane.config, next, 'keyboard')
  }

  function moveFocusedTab(delta) {
    const pane = focusedPaneConfig()
    if (!pane) return
    const tabs = pane.config.tabs
    const len = tabs.length
    if (len < 2) return
    const idx = pane.config.activeTabIndex
    const next = idx + delta
    if (next < 0 || next >= len) return
    pendingRevealPanes.add(pane.id)
    captureBefore('pointer')
    const tmp = tabs[idx]
    tabs[idx] = tabs[next]
    tabs[next] = tmp
    pane.config.activeTabIndex = next
    focusedPaneId = pane.id
    bumpConfig()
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
    const pane = focusedPaneConfig()
    if (!pane) return
    const tabId = pane.config.tabs[pane.config.activeTabIndex]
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
        item.requestHostReload()
        return true
      },
      switchFocusedTab,
      moveFocusedTab,
      activatePaneDirection,
      closeFocusedTab,
      togglePaneFullscreen: toggleFocusedPaneFullscreen,
      exitPaneFullscreen,
      activateView: activateViewById,
      addFocusedTab: () => {
        const pane = focusedPaneConfig()
        if (pane) handleAddTabClick(pane.config)
      },
      animateNewTab: (paneId, fromIdx, toIdx) => {
        for (let i = 0; i < solved.paneList.length; i++) {
          if (solved.paneList[i].id === paneId) {
            startTabSlide(solved.paneList[i], fromIdx, toIdx)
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
      const r = contentRect(pane)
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
      if (dragState.hover && ghostPos) add(ghostPos)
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
        const vBox = computeClippedReflowBox(vst, contentRect(pane), 0)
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
        const toView = contentRect(pane)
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
          const vRes = stepSpringRect(vst, contentRect(pane), dt, springParams)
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
    if (structuralSnap || tabMotion.snap) return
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

  // ── Sibling tab FLIP animation (tabDurMs Snappy, 1px threshold) ──
  function startTabFlipAnimation(beforeTabLefts, cause) {
    if (flipRaf) {
      cancelFrame(flipRaf)
      flipRaf = 0
    }
    if (structuralSnap || tabMotion.snap) {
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
      const deltas = computeTabFlipDeltas(prevL, nextL, TAB_FLIP_THRESHOLD_PX)
      deltas.forEach((dx, tid) => {
        if (Math.abs(dx) >= TAB_FLIP_THRESHOLD_PX) startDeltas.set(pane.id + ':' + tid, dx)
      })
    }
    if (startDeltas.size === 0) {
      tabFlipDx = new Map()
      return
    }
    const startedAt = nowMs()
    const dur = Math.max(1, tabMotion.durationMs)
    const curve = tabMotion.curve
    const step = () => {
      const frame = tabFlipFrame(1, nowMs() - startedAt, dur, curve)
      if (frame.done) {
        tabFlipDx = new Map()
        flipRaf = 0
        return
      }
      const rem = 1 - frame.eased
      const next = new Map()
      startDeltas.forEach((dx, key) => {
        const cur = Math.round(dx * rem * 100) / 100
        if (cur !== 0) next.set(key, cur)
      })
      tabFlipDx = next
      flipRaf = requestFrame(step)
    }
    step()
  }

  // ── Interruptible duration-based active-tab pill (tabDurMs Snappy) ──
  function snapAllActivePills() {
    if (pillRaf) {
      cancelFrame(pillRaf)
      pillRaf = 0
    }
    pillTweens.clear()
    pillFollowUntil = 0
    const next = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const rect = measureActiveTabLocalRect(pane)
      if (rect) next.set(pane.id, rect)
    }
    pillRects = next
  }

  function animateActivePills(cause) {
    const targets = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const rect = measureActiveTabLocalRect(pane)
      if (rect) targets.set(pane.id, rect)
    }
    const snapNow = suppressPillGlide || tabMotion.snap || livePaneSprings.size > 0 || pillRects.size === 0
    if (snapNow) {
      suppressPillGlide = false
      if (pillRaf) {
        cancelFrame(pillRaf)
        pillRaf = 0
      }
      pillTweens.clear()
      pillFollowUntil = 0
      pillRects = targets
      return
    }

    const nextImmediate = new Map(pillRects)
    const startedAt = nowMs()
    const dur = Math.max(1, tabMotion.durationMs)
    const curve = tabMotion.curve
    if (collapseInactiveTabs) pillFollowUntil = startedAt + tabMotion.durationMs + TAB_PILL_FOLLOW_GRACE_MS
    else pillFollowUntil = 0
    targets.forEach((t, paneId) => {
      const prev = pillRects.get(paneId)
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
      if (pillFollowUntil > 0) {
        if (!pillRaf) pillRaf = requestFrame(followStep)
        return
      }
      return
    }
    pillRects = nextImmediate

    function curTargetsNow() {
      const cur = new Map()
      for (let i = 0; i < solved.paneList.length; i++) {
        const pane = solved.paneList[i]
        const rect = measureActiveTabLocalRect(pane)
        if (rect) cur.set(pane.id, rect)
      }
      return cur
    }

    const step = () => {
      pillRaf = 0
      const now = nowMs()
      const curTargets = curTargetsNow()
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
            h: tw.from.h + (t.h - tw.from.h) * eased,
          })
        }
      })
      for (const id of [...pillTweens.keys()]) {
        if (!curTargets.has(id)) pillTweens.delete(id)
      }
      pillRects = next
      if (pillTweens.size === 0) {
        if (collapseInactiveTabs && now < pillFollowUntil) {
          pillRaf = requestFrame(followStep)
          return
        }
        pillRaf = 0
        return
      }
      pillRaf = requestFrame(step)
    }

    function followStep() {
      pillRaf = 0
      const now = nowMs()
      const curTargets = curTargetsNow()
      if (pillTweens.size === 0) {
        pillRects = curTargets
        if (collapseInactiveTabs && now < pillFollowUntil) {
          pillRaf = requestFrame(followStep)
        }
        return
      }
      // Active tween still running: reuse the tween stepper next frame.
      pillRaf = requestFrame(step)
    }

    if (!pillRaf) pillRaf = requestFrame(step)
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

  // ── Gliding drop ghost via pure core lerpRect ──
  function stepGhost() {
    const target = dragState?.active ? dragState.hover?.ghostRect : null
    if (!target) {
      ghostPos = null

      ghostRaf = 0
      return
    }
    const now = nowMs()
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
    ghostRaf = res.settled ? 0 : requestFrame(stepGhost)
  }

  function updateGhostTarget(target) {
    if (!target) {
      ghostPos = null
      if (ghostRaf) {
        cancelFrame(ghostRaf)
        ghostRaf = 0
      }
      return
    }
    if (!ghostPos || effectiveMotion !== 'full') {
      ghostPos = { ...target }
      ghostLastTs = nowMs()
      return
    }
    if (!ghostRaf) {
      ghostLastTs = nowMs()
      ghostRaf = requestFrame(stepGhost)
    }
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
    scheduleTimer(() => {
      if (!overflowBootstrapped) {
        overflowBootstrapped = true
        for (let i = 0; i < solved.paneList.length; i++) revealIds.add(solved.paneList[i].id)
      }
      refreshOverflow(revealIds)
    }, 0)

    const before = untrack(() => pendingBefore)
    if (before) {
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
          if (tabsChanged) startTabFlipAnimation(before.tabLefts, before.cause)
          animateActivePills(before.cause)
        }, 0)
      })
    } else if (!resizeState) {
      untrack(() => {
        scheduleTimer(() => {
          if (resizeState) return
          let pillsStale = pillRects.size === 0 || pillRects.size !== solved.paneList.length
          if (!pillsStale) {
            for (let i = 0; i < solved.paneList.length; i++) {
              if (!pillRects.has(solved.paneList[i].id)) {
                pillsStale = true
                break
              }
            }
          }
          if (pillsStale) {
            snapAllActivePills()
            suppressPillGlide = false
          }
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

  // ── Window-tab slide (contract §2: outgoing leaves, incoming stays underneath) ──
  function startTabSlide(pane, fromIdx, toIdx) {
    if (!pane) return
    const fromViewId = pane.config.tabs[fromIdx]
    const toViewId = pane.config.tabs[toIdx]
    if (!fromViewId || !toViewId || fromViewId === toViewId) return
    const dir = Math.sign(toIdx - fromIdx) || 1
    tabSlideTrack.start({
      paneId: pane.id,
      fromViewId,
      toViewId,
      travelPx: contentRect(pane).w,
      dir,
      durationMs: tabMotion.durationMs,
      curveName: tabMotion.curveName,
      snap: tabMotion.snap,
    })
  }

  // ── Tabs: activation, add, close, split & keyboard ──
  function activateTab(paneConfig, idx, cause = 'pointer') {
    focusedPaneId = paneConfig.id
    if (paneConfig.activeTabIndex === idx) return
    hapticTick('detent')
    pendingRevealPanes.add(paneConfig.id)
    let pane = null
    for (let i = 0; i < solved.paneList.length; i++) {
      if (solved.paneList[i].id === paneConfig.id) {
        pane = solved.paneList[i]
        break
      }
    }
    startTabSlide(pane, paneConfig.activeTabIndex, idx)
    // Keyboard tab switching is tab-local: use the same animated tab path as pointer.
    captureBefore(cause === 'keyboard' ? 'pointer' : cause)
    paneConfig.activeTabIndex = idx
    bumpConfig()
  }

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

  function handleSplitFromView(viewId, direction) {
    const owner = viewOwnership.ownerMap.get(viewId)
    if (owner) {
      const side =
        direction === 'right' ? 'right' : direction === 'left' ? 'left' : direction === 'up' ? 'top' : 'bottom'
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
    if (!stageNode || dragState || resizeState || junctionState || !onAddTab) return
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
    if (isPinOverlay) onPinDragCancel?.()
    dragState = null
    groupGhost = null
    updateGhostTarget(null)
  }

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
    updateGhostTarget(hover ? hover.ghostRect : null)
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
    externalDrag = { active: Boolean(payload.active), hover }
    return hover
  }

  function externalDragEnd(clientX, clientY, payload) {
    const hover = computeExternalHover(clientX, clientY, payload?.sourceGroup, payload?.tabIds || [])
    externalDrag = null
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
  function onResizerPointerDown(ev, rz) {
    disarmDwell()
    menuPaneId = null
    activeResizerId = rz.id
    const target = ev.currentTarget
    resizeState = { rz, target, pointerId: ev.pointerId }
    setPointerCapture(target, ev.pointerId)
  }

  function onResizerPointerMove(ev, rz) {
    if (!stageNode) return
    if (!resizeState) {
      if (junctionState || dragState || !onInsertPaneAtGutter) return
      const key = `pane:${rz.id}`
      if (hoverDwell?.key === key) return
      const point = pointInStage(ev)
      if (!point) return
      armDwell(key, point, { kind: 'pane', resizerId: rz.id })
      return
    }
    if (resizeState.rz.id !== rz.id) return
    const stageRect = getRect(stageNode)
    const pt = pointOf(ev)
    const isHoriz = rz.direction === 'horizontal'
    const posInStage = isHoriz ? pt.x - stageRect.x : pt.y - stageRect.y
    const nextRatio = pointerToSplitRatio(rz, posInStage, gap)
    const res = applySplitRatio(rz.split, rz.index, nextRatio, {
      min: rz.minRatio,
      max: rz.maxRatio,
    })
    if (res.changed) {
      suppressPillGlide = true
      bumpConfig()
    }
  }

  function onResizerPointerLeave(rz) {
    if (resizeState) return
    cancelDwellKey(`pane:${rz.id}`)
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
      max: rz.maxRatio,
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
      max: rz.maxRatio,
    })
    if (res.changed) {
      suppressPillGlide = true
      bumpConfig()
    }
  }

  // ── Junctions: both split points move together when 3+ panes meet ──
  function onJunctionDown(ev, j) {
    disarmDwell()
    menuPaneId = null
    activeJunctionId = j.id
    const target = ev.currentTarget
    junctionState = { j, target, pointerId: ev.pointerId }
    setPointerCapture(target, ev.pointerId)
  }

  function onJunctionMove(ev, j) {
    if (!junctionState || junctionState.j.id !== j.id || !stageNode) return
    const stageRect = getRect(stageNode)
    const pt = pointOf(ev)
    const changed = applyJunctionResize(j, pt.x - stageRect.x, pt.y - stageRect.y, gap)
    if (changed) {
      suppressPillGlide = true
      bumpConfig()
    }
  }

  function onJunctionUp() {
    if (!junctionState) return
    const { target, pointerId } = junctionState
    junctionState = null
    activeJunctionId = null
    releasePointerCapture(target, pointerId)
    snapAllActivePills()
  }

  function onJunctionDoubleClick(j) {
    if (!equalizeJunction(j)) return
    captureBefore('pointer')
    bumpConfig()
  }

  function onJunctionKeyDown(ev, j) {
    if (!nudgeJunction(j, ev.key, Boolean(ev.shiftKey), PANE_KEYBOARD_NUDGE_STEP)) return
    ev.preventDefault?.()
    suppressPillGlide = true
    bumpConfig()
  }
</script>

<box
  {@attach attachStage}
  objectName="horizon-stage"
  class="relative flex-1 min-h-0 min-w-0 w-full bg-transparent overflow-hidden"
  onpointerdown={() => disarmDwell()}
  oncontextmenu={(ev) => emitContextMenu(ev, { region: 'workspace' })}>
  <!-- Layer 0: Retiring pane fade-out ghosts (chrome-only, behind live panes) -->
  {#each retiringGhosts as g (g.key)}
    <box
      objectName={`retiring-ghost-${g.paneId}`}
      x={g.x}
      y={g.y}
      width={g.w}
      height={g.h}
      class={`absolute pointer-events-none rounded-[10px] border overflow-hidden ${isGlass ? `border-[${HL_GLASS.borderLayer2}] bg-[${HL_GLASS.layer2}]` : 'border-[var(--hl-frame)]/40 bg-[var(--hl-layer2)]'} opacity-${Math.round((1 - (g.eased ?? 0)) * 100)} zoom-[${(1 - (1 - RETIRE_SCALE) * (g.eased ?? 0)).toFixed(3)}]`}>
      <box class="px-2 py-2">
        <text class="text-xs text-[var(--hl-muted)]">{g.title}</text>
      </box>
    </box>
  {/each}

  <!-- Layer 1: Flat keyed panes (Translate + Clip outer wrapper, final-size inner card) -->
  {#each solved.paneList as pane (pane.id)}
    {@const pClip = resolvePaneClipBox(pane)}
    {@const isShaking = shakeState && shakeState.paneId === pane.id}
    {@const shakeDx = isShaking ? shakeState.dx : 0}
    {@const px = (pClip ? pClip.x : pane.x) + shakeDx}
    {@const py = pClip ? pClip.y : pane.y}
    {@const pw = pClip ? pClip.w : pane.w}
    {@const ph = pClip ? pClip.h : pane.h}
    {@const pill = pillRects.get(pane.id)}
    {@const activeTabId = pane.config.tabs[pane.config.activeTabIndex]}
    {@const paneFs = paneFullscreenActive(config)}
    {@const activeIsGroup = Boolean(activeTabId && groupLayouts[activeTabId])}
    {@const activeIsDragging = Boolean(
      dragState && dragState.active && activeTabId && dragState.tabIds.indexOf(activeTabId) !== -1,
    )}
    {@const isPaneEntering = isPaneEnteringNow(pane.id)}
    {@const paneFocused = effectiveFocusedPaneId === pane.id}
    {@const well = contentRect(pane)}
    {@const tabSlide = tabSlides.get(pane.id)}
    {@const paneSliding = Boolean(tabSlide && tabSlide.toViewId === activeTabId && pane.config.tabs.indexOf(tabSlide.fromViewId) !== -1)}
    {@const chromeRow = chromeRowForPane(pane)}
    {@const chromeEntry = toolbarPresence.get(pane.id)}
    {@const viewToolbar = chromeEntry ? chromeEntry.toolbar : chromeRow.toolbar}
    {@const leftSidebar = chromeEntry ? chromeEntry.leftSidebar : chromeRow.leftSidebar}
    {@const rightSidebar = chromeEntry ? chromeEntry.rightSidebar : chromeRow.rightSidebar}
    {@const toolbarH = animatedToolbarHeight(pane)}
    {@const toolbarProgress = chromeEntry ? chromeEntry.progress : 1}
    {@const tabMetrics = animatedTabbarMetrics(pane)}
    {@const tabH = tabMetrics.height}
    {@const tabP = tabMetrics.progress}
    {@const tabHClass = `h-[${tabH}px]`}
    {@const tabWClass = `w-[${tabH}px]`}
    {@const sideRects = sidebarRectsForPane(pane)}
    {@const leftSidebarOpen = isPaneSidebarOpen(pane, 'left')}
    {@const rightSidebarOpen = isPaneSidebarOpen(pane, 'right')}
    {@const faceBg = isGlass ? HL_GLASS.layer2 : HL.layer2}
    {@const singlePane = solved.paneList.length <= 1}
    {@const faceBorder = isShaking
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
              : 'border-[var(--hl-frame)]/40'}
    {@const rimTopColor = isGlass
      ? paneFocused
        ? HL_GLASS.rimTopFocused
        : HL_GLASS.rimTop
      : paneFocused
        ? HL_GLASS.solidRimTopFocused
        : HL_GLASS.solidRimTop}
    {@const wellClass = `absolute ${wellSurfaceClass(paneFocused)}`}
    {@const barHover = isGlass
      ? `hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
      : 'hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}
    {@const ov = overflowByPane.get(pane.id)}
    {@const scrollX = ov ? ov.scrollX : 0}
    {@const compactHeader = pane.w < 360}
    {@const minimalHeader = pane.w < 250}
    {@const collapseActiveTab = compactHeader && collapseInactiveTabs}
    <box
      objectName={`pane-${pane.id}`}
      class={`absolute rounded-[10px] overflow-hidden transition-opacity duration-150 ease-out ${isPaneEntering ? 'opacity-0' : dragState?.isGroupDrag && dragState.active && dragState.sourceGroup === pane.config ? 'opacity-55' : 'opacity-100'}`}
      x={px}
      y={py}
      width={pw}
      height={ph}
      onpointerenter={() => { if (!dragState) focusedPaneId = pane.id }}
      onpointerdown={() => { disarmDwell(); focusedPaneId = pane.id; menuPaneId = null }}
      oncontextmenu={(ev) => emitContextMenu(ev, { region: 'pane', paneId: pane.id, tabId: activeTabId })}>
      <box
        class={`absolute rounded-[10px] border bg-[${faceBg}] overflow-hidden ${faceBorder}`}
        x={0}
        y={0}
        width={Math.max(0, pane.w - 1)}
        height={Math.max(0, pane.h - 1)}>
        <!-- L3 content well backdrop (hidden when a Group tab is active: the nested stage fills the well) -->
        {#if !activeIsGroup}
          <box
            objectName={`pane-well-${pane.id}`}
            x={well.x - pane.x - borderWidth}
            y={well.y - pane.y - borderWidth}
            width={well.w}
            height={well.h}
            class={`${wellClass} opacity-100`} />
        {/if}
        {#if !paneSliding && sideRects.leftRect && sideRects.left}
          <ViewSidebar
            objectName={`pane-sidebar-left-${pane.id}`}
            side="left"
            sidebar={sideRects.left}
            progress={sideRects.left.progress ?? 1}
            x={sideRects.leftRect.x - pane.x - borderWidth}
            y={sideRects.leftRect.y - pane.y - borderWidth}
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
            x={sideRects.rightRect.x - pane.x - borderWidth}
            y={sideRects.rightRect.y - pane.y - borderWidth}
            width={sideRects.rightRect.w}
            height={sideRects.rightRect.h}
            {material}
            onAction={(actionId) => onSidebarAction?.(activeTabId, 'right', actionId)} />
        {/if}
        {#if isLitRim && !singlePane}
          <box
            objectName={`pane-rim-${pane.id}`}
            class={`absolute top-0 left-2 right-2 h-px pointer-events-none bg-[${rimTopColor}]`} />
        {/if}
        {#if tabH > 0.5}
        <box
          {@attach attachTabBar(pane.id)}
          objectName={`tabbar-${pane.id}`}
          x={panePadding}
          y={panePadding}
          width={Math.max(0, pane.w - (borderWidth + panePadding) * 2)}
          height={tabH}
          class="absolute flex flex-row items-center gap-1 min-w-0"
          oncontextmenu={(ev) => emitContextMenu(ev, { region: 'tabbar', paneId: pane.id, tabId: activeTabId })}>
          <!-- Tab viewport: clips + scrolls the strip; subtle edge rules mark overflow -->
          <box
            {@attach attachTabViewport(pane.id)}
            objectName={`tabviewport-${pane.id}`}
            class={`relative z-1 flex flex-row items-center ${tabHClass} min-w-0 shrink overflow-hidden`}>
            {#if pill}
              <box
                objectName={`active-pill-${pane.id}`}
                x={pill.x}
                y={pill.y}
                width={pill.w}
                height={pill.h}
                class={`absolute z-0 pointer-events-none rounded border ${wellBorder} transition-opacity duration-${TAB_PILL_OPACITY_MS} ease-out ${isGlass ? `bg-[${HL_GLASS.tabActiveBg}]` : 'bg-[var(--hl-tab-active-bg)]'} ${activeIsDragging ? `opacity-${Math.round(TAB_PILL_DRAG_OPACITY * 100)}` : 'opacity-100'}`} />
            {/if}
            <box
              {@attach attachTabStrip(pane.id)}
              objectName={`tabs-${pane.id}`}
              role="tablist"
              class={`relative z-1 flex flex-row items-center gap-1 ${tabHClass} shrink-0 ${scrollX > 0.5 ? `translate-x-[-${scrollX.toFixed(2)}px]` : ''}`}
              onpointermove={(ev) => onTabStripPointerMove(ev, pane)}
              onpointerleave={() => onTabStripPointerLeave(pane)}>
              {#each pane.config.tabs as tabId, idx (tabId)}
                {@const isActive = idx === pane.config.activeTabIndex}
                {@const isCollapsed = collapseAllTabs || (collapseInactiveTabs && (!isActive || collapseActiveTab))}
                {@const tabTitle = viewTitle(tabId)}
                {@const longTitle = tabTitle.length > 16}
                {@const isDraggingThis = Boolean(dragState && dragState.active && dragState.tabIds.indexOf(tabId) !== -1)}
                {@const enterEntry = enteringTabs.get(tabId)}
                {@const isEntering = Boolean(enterEntry)}
                {@const enterEased = enterEntry ? (enterEntry.eased ?? 0) : 1}
                {@const enterScale = TAB_ENTER_SCALE + (1 - TAB_ENTER_SCALE) * enterEased}
                {@const enterTx = -TAB_ENTER_OFFSET_PX + TAB_ENTER_OFFSET_PX * enterEased}
                {@const flipDx = tabFlipDx.get(pane.id + ':' + tabId) ?? 0}
                {@const tabRest = isGlass
                  ? `bg-transparent border-[${HL_GLASS.borderSubtle}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
                  : 'bg-transparent border-[var(--hl-frame)]/35 hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}
                {@const isGroupTab = Boolean(groupLayouts[tabId])}
                {@const favicon = viewFavicon(tabId)}
                {@const fadePct = isEntering ? Math.round(enterEased * 100) : isDraggingThis ? Math.round(TAB_PILL_DRAG_OPACITY * 100) : 100}
                {@const tabTransform = isEntering
                  ? `translate-x-[${enterTx.toFixed(2)}px] zoom-[${enterScale.toFixed(3)}]`
                  : flipDx !== 0
                    ? `translate-x-[${flipDx}px]`
                    : `transition duration-${effectiveHoverMs} ease-out`}
                <box
                  {@attach attachTabEl(pane.id, tabId)}
                  objectName={`tab-${tabId}`}
                  role="tab"
                  aria-selected={isActive}
                  tabindex={isActive ? 0 : -1}
                  class={`group relative z-1 flex flex-row items-center ${tabHClass} shrink-0 rounded border cursor-grab overflow-hidden ${isCollapsed ? `justify-center gap-0 px-0 ${tabWClass}` : 'gap-[6px] px-2 max-w-[168px]'} ${isActive ? 'bg-transparent border-transparent' : tabRest} ${isDraggingThis ? 'border-dashed border-[var(--hl-accent)]' : ''} ${tabTransform} ${isEntering ? '' : 'scale-100'} opacity-${fadePct}`}
                  onpointerdown={(ev) => onTabPointerDown(ev, pane, tabId)}
                  onpointermove={onTabPointerMove}
                  onpointerup={onTabPointerUp}
                  onpointercancel={cancelTabDrag}
                  onkeydown={(ev) => onTabKeyDown(ev, pane, idx, tabId)}
                  oncontextmenu={(ev) => emitContextMenu(ev, { region: 'tab', paneId: pane.id, tabId })}>
                  {#if favicon}
                    <image objectName={`tab-favicon-${tabId}`} src={favicon} class="w-3 h-3 shrink-0 object-contain" />
                  {:else}
                    <icon name={viewIcon(tabId)} class={`w-3 h-3 shrink-0 text-[${isGroupTab ? 'var(--hl-tone-success)' : 'var(--hl-accent)'}]`} />
                  {/if}
                  {#if !isCollapsed}
                    <text
                      objectName={`tab-label-${tabId}`}
                      class={`text-[11px] font-medium ${longTitle ? 'truncate max-w-[112px]' : ''} ${isActive ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)] group-hover:text-[var(--hl-fg)]'}`}>
                      {tabTitle}
                    </text>
                    <button
                      objectName={`tab-close-${tabId}`}
                      class={`flex items-center justify-center w-4 h-4 rounded-[3px] shrink-0 ${isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'} hover:bg-[var(--hl-fg)]/14`}
                      onpointerdown={(ev) => ev.stopPropagation?.()}
                      onclick={(ev) => {
                        ev.stopPropagation?.()
                        handleCloseTabClick(tabId, 'pointer')
                      }}>
                      <icon name="x" class="w-3 h-3 text-[var(--hl-muted)]" />
                    </button>
                  {/if}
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
              onclick={() => scrollTabsStep(pane, -1)}>
              <box class={`w-px h-4 rounded-full ${isGlass ? 'bg-[var(--hl-fg)]/35 group-hover:bg-[var(--hl-fg)]/75' : 'bg-[var(--hl-frame)] group-hover:bg-[var(--hl-fg)]/60'}`} />
            </button>
            <button
              objectName={`tab-scroll-right-${pane.id}`}
              aria-label="Scroll tabs right"
              class={`group absolute z-2 right-0 top-0 ${tabHClass} w-[10px] flex items-center justify-center transition-opacity duration-150 ${ov && ov.rightCount > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
              onclick={() => scrollTabsStep(pane, 1)}>
              <box class={`w-px h-4 rounded-full ${isGlass ? 'bg-[var(--hl-fg)]/35 group-hover:bg-[var(--hl-fg)]/75' : 'bg-[var(--hl-frame)] group-hover:bg-[var(--hl-fg)]/60'}`} />
            </button>
          </box>
          {#if !minimalHeader}
            <button
              objectName={`tab-add-${pane.id}`}
              class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded shrink-0 ${PRESS_ICON_MOTION} bg-transparent ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
              onclick={() => handleAddTabClick(pane.config)}>
              <icon name="plus" class="w-3 h-3 text-[var(--hl-muted)]" />
            </button>
          {/if}
          <box
            objectName={`group-grip-${pane.id}`}
            aria-label="Drag group"
            class={`flex-1 min-w-0 ${tabHClass} rounded cursor-grab`}
            onpointerdown={(ev) => onGroupGripPointerDown(ev, pane)}
            onpointermove={onTabPointerMove}
            onpointerup={onTabPointerUp}
            onpointercancel={cancelTabDrag} />
          <button
            objectName={`pane-menu-${pane.id}`}
            aria-expanded={menuPaneId === pane.id}
            class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border shrink-0 ${menuPaneId === pane.id ? `bg-[${isGlass ? HL_GLASS.layer3hover : HL.layer3hover}] ${isGlass ? `border-[${HL_GLASS.borderHover}]` : `border-[${HL.frame}]/65`}` : `border-transparent ${barHover}`}`}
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
            x={panePadding}
            y={panePadding + tabH + headerGap * tabP}
            width={Math.max(0, pane.w - (borderWidth + panePadding) * 2)}
            {material}
            onAction={(actionId) => onToolbarAction?.(activeTabId, actionId)}
            onNavigate={(url) => { if (activeTabId) onToolbarNavigate?.(activeTabId, url) }}
            onToggleSidebar={(side) => togglePaneSidebar(pane, side)} />
        {/if}
      </box>
    </box>
  {/each}

  <!-- Layer 2: Flat keyed view hosts across outer panes + nested groups (m:1) -->
  {#each orderedViewIds as viewId (viewId)}
    {@const owner = viewOwnership.ownerMap.get(viewId)}
    {@const nested = nestedLeafViews.get(viewId)}
    {@const isNestedLeaf = !owner && Boolean(nested)}
    {@const rect = isNestedLeaf ? nested.rect : owner ? contentRect(owner.pane) : { x: 0, y: 0, w: 0, h: 0 }}
    {@const vClip = isNestedLeaf ? null : resolveViewClipBox(viewId, owner, rect)}
    {@const isShaking = !isNestedLeaf && owner && shakeState && shakeState.paneId === owner.pane.id}
    {@const shakeDx = isShaking ? shakeState.dx : 0}
    {@const isViewPaneEntering = !isNestedLeaf && Boolean(owner && isPaneEnteringNow(owner.pane.id))}
    {@const isGroupView = !isNestedLeaf && Boolean(groupLayouts[viewId])}
    {@const slide = isNestedLeaf ? nestedLeafSlideViews.get(viewId) : tabSlideViews.get(viewId)}
    {@const slideDx = slide ? slide.dx : 0}
    {@const isSlideOutgoing = Boolean(slide && slide.outgoing)}
    {@const slideCardClass = slide && owner && !isGroupView ? wellSurfaceClass(effectiveFocusedPaneId === owner.pane.id) : ''}
    {@const viewVisible = isNestedLeaf ? Boolean(nested.visible || isSlideOutgoing) : Boolean(owner && (owner.isActive || isSlideOutgoing))}
    {@const wrapperClass = isNestedLeaf
      ? `absolute overflow-hidden rounded ${viewVisible ? '' : 'hidden'}`
      : `absolute overflow-hidden transition-opacity duration-150 ease-out ${isGroupView ? 'rounded-[10px]' : 'rounded'} ${isViewPaneEntering ? 'opacity-0' : 'opacity-100'}${viewVisible ? '' : ' hidden'}`}
    <box
      objectName={isNestedLeaf ? `group-view-${viewId}` : `view-${viewId}`}
      x={(vClip ? vClip.x : rect.x) + shakeDx}
      y={vClip ? vClip.y : rect.y}
      width={vClip ? vClip.w : rect.w}
      height={vClip ? vClip.h : rect.h}
      class={wrapperClass}>
      <box objectName={`view-slide-${viewId}`} class={`absolute ${slideCardClass} ${slideDx ? `translate-x-[${slideDx}px]` : ''}`} x={0} y={0} width={rect.w} height={rect.h}>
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
            title={viewTitle(viewId)}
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
      class={`absolute z-[8000] pointer-events-none rounded-[10px] border px-2 py-1 ${isGlass ? 'border-[var(--hl-accent)] bg-[var(--hl-tab-active-bg)]/88' : 'border-[var(--hl-accent)] bg-[var(--hl-tab-active-bg)]'}`}>
      <text class="text-[11px] font-medium text-[var(--hl-fg)]">{groupGhost.label}</text>
    </box>
  {/if}
  <box objectName="live-announcement" class="absolute w-px h-px opacity-0 overflow-hidden pointer-events-none" x={0} y={0}>
    <text class="text-[10px] text-[var(--hl-fg)]">{liveAnnouncement}</text>
  </box>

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
      class={`group absolute flex items-center justify-center bg-transparent ${isHoriz ? 'cursor-col-resize' : 'cursor-row-resize'}`}
      onpointerdown={(ev) => onResizerPointerDown(ev, rz)}
      onpointermove={(ev) => onResizerPointerMove(ev, rz)}
      onpointerleave={() => onResizerPointerLeave(rz)}
      onpointerup={onResizerPointerUp}
      onpointercancel={onResizerPointerUp}
      ondblclick={() => onResizerDoubleClick(rz)}
      onkeydown={(ev) => onResizerKeyDown(ev, rz)}>
      <box class={`rounded-full bg-[var(--hl-accent)] ${isHoriz ? `w-0.5 ${gripHClass}` : `h-0.5 ${gripWClass}`} ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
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
    {@const isActive = activeJunctionId === j.id}
    <box
      objectName={`junction-${j.id}`}
      role="separator"
      tabindex={0}
      aria-label={`Resize ${j.paneCount} pane junction`}
      x={j.x}
      y={j.y}
      width={j.w}
      height={j.h}
      class="group absolute z-2 flex items-center justify-center bg-transparent cursor-move"
      onpointerdown={(ev) => onJunctionDown(ev, j)}
      onpointermove={(ev) => onJunctionMove(ev, j)}
      onpointerup={onJunctionUp}
      onpointercancel={onJunctionUp}
      ondblclick={() => onJunctionDoubleClick(j)}
      onkeydown={(ev) => onJunctionKeyDown(ev, j)}>
      <box class={`w-1.5 h-1.5 rounded-full bg-[var(--hl-accent)] ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
    </box>
  {/each}

  <!-- Pane actions menu (⋯ trigger in the tab bar) -->
  {#if menuPane}
    {@const mp = menuPane}
    {@const menuActiveId = mp ? mp.config.tabs[mp.config.activeTabIndex] : null}
    {@const menu = paneMenuMetrics(mp)}
    {@const canH = mp ? canSplitRect(mp, 'right', { gap, outerPadding, minPaneW, minPaneH }) : false}
    {@const canV = mp ? canSplitRect(mp, 'bottom', { gap, outerPadding, minPaneW, minPaneH }) : false}
    {@const paneFullscreen = paneFullscreenActive(config)}
    <box
      objectName="pane-menu"
      x={menu.x}
      y={menu.y}
      width={menu.width}
      class={`absolute z-[9000] flex flex-col p-1 rounded-lg border overflow-hidden ${isGlass ? `border-[${HL_GLASS.borderHover}] bg-[var(--hl-popover)]/82` : 'border-[var(--hl-frame)]/65 bg-[var(--hl-popover)]'}`}>
      <!-- H / V split actions moved here from the view cards. -->
      <button
        objectName="pane-menu-split-right"
        class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
        onclick={() => { const vid = menuActiveId; menuPaneId = null; handleSplitFromView(vid, 'right') }}>
        <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">Split H</text>
        <text class={`text-[10px] font-mono shrink-0 whitespace-nowrap ${canH ? 'text-[var(--hl-muted)]' : 'text-[var(--hl-tone-danger)]'}`}>{canH ? 'right' : 'min'}</text>
      </button>
      <button
        objectName="pane-menu-split-down"
        class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
        onclick={() => { const vid = menuActiveId; menuPaneId = null; handleSplitFromView(vid, 'down') }}>
        <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">Split V</text>
        <text class={`text-[10px] font-mono shrink-0 whitespace-nowrap ${canV ? 'text-[var(--hl-muted)]' : 'text-[var(--hl-tone-danger)]'}`}>{canV ? 'down' : 'min'}</text>
      </button>
      {#if onUngroupTabs && mp && mp.config.tabs.length > 1}
        {@const canUngroup = canH || canV}
        <button
          objectName="pane-menu-ungroup"
          class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const pid = mp.id; menuPaneId = null; onUngroupTabs(pid) }}>
          <text class={`text-xs whitespace-nowrap ${canUngroup ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)]'}`}>Ungroup Tabs</text>
          <text class={`text-[10px] font-mono shrink-0 whitespace-nowrap ${canUngroup ? 'text-[var(--hl-muted)]' : 'text-[var(--hl-tone-danger)]'}`}>{canUngroup ? `${mp.config.tabs.length} tabs` : 'min'}</text>
        </button>
      {/if}
      {#if onUngroupTabs && mp && mp.config.tabs.length === 1}
        <button
          objectName="pane-menu-toggle-group"
          class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const pid = mp.id; menuPaneId = null; onUngroupTabs(pid) }}>
          <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">{isPaneGrouped(mp.config) ? 'Ungroup Pane' : 'Group Pane'}</text>
          <text class="text-[10px] font-mono shrink-0 whitespace-nowrap text-[var(--hl-muted)]">⌘G</text>
        </button>
      {/if}
      <button
        objectName="pane-menu-fullscreen"
        class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
        onclick={() => { const vid = menuActiveId; menuPaneId = null; togglePaneFullscreenForView(vid) }}>
        <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">{paneFullscreen ? 'Exit pane fullscreen' : 'Pane fullscreen'}</text>
        <text class="text-[10px] font-mono shrink-0 whitespace-nowrap text-[var(--hl-muted)]">{paneFullscreen ? 'Esc' : '⌥⇧F'}</text>
      </button>
      <box class={`h-px my-1 mx-0.5 ${isGlass ? `bg-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-frame)]/35'}`} />
      {#if mp}
        <button
          objectName="pane-menu-move-left"
          class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const pid = mp.id; menuPaneId = null; movePaneGroup(pid, -1) }}>
          <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">Move Group Left</text>
          <text class="text-[10px] font-mono shrink-0 whitespace-nowrap text-[var(--hl-muted)]">alt+shift+←</text>
        </button>
        <button
          objectName="pane-menu-move-right"
          class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const pid = mp.id; menuPaneId = null; movePaneGroup(pid, 1) }}>
          <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">Move Group Right</text>
          <text class="text-[10px] font-mono shrink-0 whitespace-nowrap text-[var(--hl-muted)]">alt+shift+→</text>
        </button>
        <button
          objectName="pane-menu-new-tab"
          class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const pc = mp.config; menuPaneId = null; handleAddTabClick(pc) }}>
          <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">New Tab</text>
          <text class="text-[10px] font-mono shrink-0 whitespace-nowrap text-[var(--hl-muted)]">+</text>
        </button>
        {#if !isPinOverlay && onPinActiveTab}
          <button
            objectName="pane-menu-pin"
            class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
            onclick={() => { const pid = mp.id; const vid = menuActiveId; menuPaneId = null; onPinActiveTab(pid, vid) }}>
            <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">Pin Active Tab</text>
            <text class="text-[10px] font-mono shrink-0 whitespace-nowrap text-[var(--hl-muted)]">⌥⇧P</text>
          </button>
        {/if}
        {#if isPinOverlay && onUnpinActive}
          <button
            objectName="pane-menu-unpin"
            class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
            onclick={() => { const pid = mp.id; const vid = menuActiveId; menuPaneId = null; onUnpinActive(pid, vid) }}>
            <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">Unpin Active Tab</text>
          </button>
        {/if}
      {/if}
      {#if onNewGroupTab}
        <button
          objectName="pane-menu-new-group"
          class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => handleNewGroupTabClick(mp)}>
          <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">New Group Tab</text>
          <text class="text-[10px] font-mono shrink-0 whitespace-nowrap text-[var(--hl-muted)]">nested</text>
        </button>
      {/if}
      <box class={`h-px my-1 mx-0.5 ${isGlass ? `bg-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-frame)]/35'}`} />
      <button
        objectName="pane-menu-close"
        class="flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] hover:bg-[var(--hl-tone-danger)]/18"
        onclick={() => handleClosePaneClick(mp)}>
        <text class="text-xs whitespace-nowrap text-[var(--hl-tone-danger)]">Close Pane</text>
      </button>
    </box>
  {/if}

  <!-- Layer 4: Closing tab exit clones (stage-level overlay survives pane removal), drop ghost, floating drag chip -->
  {#each tabExitClones as c (c.key)}
    {@const ce = c.eased ?? 0}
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

  {#if dragState && dragState.active}
    {#if dragState.hover && ghostPos}
      {@const h = dragState.hover}
      <box
        objectName="drop-ghost"
        x={ghostPos.x}
        y={ghostPos.y}
        width={ghostPos.w}
        height={ghostPos.h}
        class={`absolute pointer-events-none ${h.kind === 'tabbar' ? 'bg-[var(--hl-accent)] rounded-sm' : h.blocked ? 'rounded border border-[var(--hl-tone-danger)] bg-[var(--hl-tone-danger)]/16' : 'rounded border border-[var(--hl-accent)] bg-[var(--hl-accent)]/16'}`} />
    {/if}
    <box
      {@attach attachDragChip}
      objectName="drag-chip"
      x={dragState.px - dragState.grabOffsetX}
      y={dragState.py - dragState.grabOffsetY}
      class={`absolute pointer-events-none rounded border px-2 py-1 opacity-95 ${isGlass ? `border-[${HL_GLASS.borderHover}] bg-[${HL_GLASS.tabActiveBg}]` : 'border-[var(--hl-frame)]/65 bg-[var(--hl-tab-active-bg)]'}`}>
      <text class="text-[11px] font-medium text-[var(--hl-fg)]">{viewTitle(dragState.activeTabId)}</text>
    </box>
  {/if}

  {#if externalDrag && externalDrag.active && externalDrag.hover && externalDrag.hover.ghostRect}
    {@const eh = externalDrag.hover}
    {@const eg = eh.ghostRect}
    <box
      objectName="external-drop-ghost"
      x={eg.x}
      y={eg.y}
      width={eg.w}
      height={eg.h}
      class={`absolute pointer-events-none ${eh.kind === 'tabbar' ? 'bg-[var(--hl-accent)] rounded-sm' : eh.blocked ? 'rounded border border-[var(--hl-tone-danger)] bg-[var(--hl-tone-danger)]/16' : 'rounded border border-[var(--hl-accent)] bg-[var(--hl-accent)]/16'}`} />
  {/if}

  {#if benchMode}
    <button
      objectName="bench-step"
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
