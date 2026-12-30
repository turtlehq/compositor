<script>
  import { untrack } from 'svelte'
  import {
    getRect,
    getSize,
    onMoved,
    onViewportResize,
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
  import { shouldSnapLayout } from './group-motion.js'
  import {
    applySplitRatio,
    canSplitRect,
    collectTabViewIds,
    commitDropHover,
    computeDropHover,
    computeLayoutRects,
    ensureTabGroupIds,
    equalizeSplitRatio,
    GHOST_CLEANUP_GRACE_MS,
    inferPaneEntrySide,
    nudgeSplitRatio,
    PANE_KEYBOARD_NUDGE_STEP,
    pointerToSplitRatio,
    resolveEffectiveMotion,
    SHAKE_DURATION_MS,
  } from '../../src/vendor/horizon-core.js'
  import {
    computeClippedReflowBox,
    computePaneEntryFromRect,
    computeShakeOffset,
    computeTabFlipDeltas,
    contentRectForPane,
    createSpringRectState,
    easeTab,
    GHOST_LERP_SPEED,
    lerpRect,
    resolveAnimationLeaf,
    springParamsForCurve,
    stepSpringRect,
  } from '../../src/vendor/formula-motion.js'
  import ViewCard from './ViewCard.svelte'
  import ViewToolbar from './ViewToolbar.svelte'
  import { toolbarForPane, toolbarHeightForPane } from './toolbars.js'
  import { groupDragPayload, isInvalidGroupTarget, moveGroupInConfig } from './group-drag.js'
  import {
    DRAG_MORPH_DURATION_MS,
    dragChassisTargetRect,
    dragLandingRect,
    sampleDragSettle,
  } from './drag-morph.js'
  import { computeGroupDragPreview } from './drag-preview.js'
  import GroupContent from './GroupContent.svelte'
  import { HL, HL_GLASS, HORIZON_METRICS, MOTION } from './palette.js'
  import {
    applyJunctionResize,
    computeResizeJunctions,
    equalizeJunction,
    nudgeJunction
  } from './junctions.js'

  const DRAG_THRESHOLD_PX = 4

  let {
    config = $bindable(),
    viewTitles = {},
    viewIcons = {},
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
    onAddTab,
    onCloseTab,
    onClosePane,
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
    onPinDragMove,
    onPinDragCancel,
    onPinDragEnd,
    viewToolbars = {},
    toolbarHeight = HORIZON_METRICS.toolbarHeight,
    onToolbarAction,
    contextScope = 'main',
    backdropSrc = '',
    backdropWidth = 1440,
    backdropHeight = 900,
    backdropOriginX = 0,
    backdropOriginY = 0,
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

  // Effective motion tier: user preference capped by system reduced-motion setting.
  let systemReduced = $state(prefersReducedMotion())
  const effectiveMotion = $derived(resolveEffectiveMotion(motion, systemReduced))
  const motionCfg = $derived({
    tabGeometryMs: Number.isFinite(Number(motionOptions?.tabGeometryMs)) ? Number(motionOptions?.tabGeometryMs) : MOTION.tabGeometryMs,
    hoverMs: Number.isFinite(Number(motionOptions?.hoverMs)) ? Number(motionOptions?.hoverMs) : MOTION.hoverMs
  })
  const effectiveHoverMs = $derived(effectiveMotion === 'full' ? motionCfg.hoverMs : 0)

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
  // Tab chrome follows the tab-bar height (24px by default, 28px in contract fixtures).
  const tabHClass = $derived(`h-[${tabBarHeight}px]`)
  const tabWClass = $derived(`w-[${tabBarHeight}px]`)

  // DOM/QML node registries for pure core drop-hover & FLIP measurement (ADR-0012).
  const tabBarNodes = new Map()
  const tabStripNodes = new Map()
  const tabViewportNodes = new Map()
  const tabNodes = new Map()
  const paneFaceNodes = new Map()
  const viewNodes = new Map()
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
  // Floating pane chassis: { x, y, w, h, label, blocked, preview, opacity }
  let groupGhost = $state(null)
  let dragGhostRaf = 0
  let dragGhostLastTs = 0
  let dragGhostGoal = null // { rect, label, blocked, preview }
  let ghostSurfaceNode = $state.raw(null)
  let ghostFaceHostNode = $state.raw(null)
  let ghostViewHostNode = $state.raw(null)
  let liveGhostComp = null
  let liveGhostHost = null
  let liveGhostSource = null
  let liveGhostPaneId = ''
  let liveGhostViewComp = null
  let liveGhostViewHost = null
  let liveGhostViewSource = null
  let liveGhostViewId = ''
  let liveGhostGeom = $state(null)
  let liveGhostActive = $state(false)
  let liveGhostFailed = $state(false)
  const ghostFreeFollow = $derived(Boolean(groupGhost && !groupGhost.preview && !groupGhost.blocked))
  const ghostFallbackReady = $derived(!ghostFreeFollow || liveGhostFailed)
  const liveGhostWell = $derived.by(() => {
    if (!groupGhost || !liveGhostGeom) return { x: 0, y: 0, w: 0, h: 0 }
    const sx = Math.max(0, groupGhost.w - 2) / Math.max(1, liveGhostGeom.paneW - 1)
    const sy = Math.max(0, groupGhost.h - 2) / Math.max(1, liveGhostGeom.paneH - 1)
    return {
      x: 1 + liveGhostGeom.x * sx,
      y: 1 + liveGhostGeom.y * sy,
      w: Math.max(0, liveGhostGeom.w * sx),
      h: Math.max(0, liveGhostGeom.h * sy),
    }
  })
  // Prospective post-drop layout shown while a dragged pane hovers an edge/center.
  let dragPreviewTargets = $state.raw(null) // Map<paneId, Rect> | null
  let dragPreviewGhostRect = $state.raw(null) // post-drop landing rect for chassis
  let dragPreviewKey = ''
  let dragPreviewPanes = $state(new Map()) // paneId -> current wrapper rect
  let dragPreviewViews = $state(new Map()) // viewId -> current content rect
  let dragPreviewSourceRect = $state(null) // moving source pane rect while previewing
  let dragPreviewSourceSpring = null
  const dragPreviewPaneSprings = new Map()
  const dragPreviewViewSprings = new Map()
  let dragPreviewRaf = 0
  let dragPreviewLastTs = 0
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
  let pillLastTs = 0
  let flipRaf = 0
  let shakeRaf = 0
  let scrollRaf = 0
  const tabWheelPending = new Map()
  const pendingTimers = new Set()
  const livePaneSprings = new Map() // paneId -> SpringRectState
  const liveViewSprings = new Map() // viewId -> SpringRectState
  const livePillSprings = new Map() // paneId -> SpringRectState

  let reflowPanes = $state(new Map()) // paneId -> ClippedReflowBox
  let reflowViews = $state(new Map()) // viewId -> ClippedReflowBox
  let enteringPanes = $state(new Set()) // paneId -> opacity-0 on frame 0 for slidefade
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
  let pendingBefore = $state(null) // snapshot captured right before a mutation (read on frame 0!)
  let suppressPillGlide = false

  function scheduleTimer(fn, ms) {
    const id = clockSetTimeout(() => {
      pendingTimers.delete(id)
      fn()
    }, ms)
    pendingTimers.add(id)
    return id
  }

  function stopAllAnimations() {
    if (reflowRaf) {
      cancelFrame(reflowRaf)
      reflowRaf = 0
    }
    if (ghostRaf) {
      cancelFrame(ghostRaf)
      ghostRaf = 0
    }
    if (dragGhostRaf) {
      cancelFrame(dragGhostRaf)
      dragGhostRaf = 0
    }
    dragGhostGoal = null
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
    if (dragPreviewRaf) {
      cancelFrame(dragPreviewRaf)
      dragPreviewRaf = 0
    }
    dragPreviewLastTs = 0
    dragPreviewPaneSprings.clear()
    dragPreviewViewSprings.clear()
    dragPreviewSourceSpring = null
    dragPreviewTargets = null
    dragPreviewGhostRect = null
    dragPreviewKey = ''
    dragPreviewSourceRect = null
    dragPreviewPanes = new Map()
    dragPreviewViews = new Map()
    reflowLastTs = 0
    pillLastTs = 0
    livePaneSprings.clear()
    liveViewSprings.clear()
    livePillSprings.clear()
    for (const id of [...pendingTimers]) clockClearTimeout(id)
    pendingTimers.clear()
    reflowPanes = new Map()
    reflowViews = new Map()
    enteringPanes = new Set()
    groupGhost = null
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

  // Immediately settle/snap live animations when effectiveMotion drops below 'full'.
  $effect(() => {
    if (effectiveMotion !== 'full') {
      const pendingGhost = dragGhostGoal
      stopAllAnimations()
      if (dragState?.active && dragState.hover?.ghostRect) {
        ghostPos = { ...dragState.hover.ghostRect }
      }
      if (pendingGhost && dragState?.active) {
        groupGhost = {
          ...pendingGhost.rect,
          label: pendingGhost.label,
          blocked: pendingGhost.blocked,
          preview: pendingGhost.preview,
          opacity: 1,
        }
      }
      snapAllActivePills()
    }
  })

  // While a lifted pane follows the pointer, mirror its live face into the
  // chassis so the real tab bar/content floats instead of an empty outline.
  function disposeLiveGhost() {
    const comp = liveGhostComp
    const viewComp = liveGhostViewComp
    liveGhostComp = null
    liveGhostHost = null
    liveGhostSource = null
    liveGhostPaneId = ''
    liveGhostViewComp = null
    liveGhostViewHost = null
    liveGhostViewSource = null
    liveGhostViewId = ''
    liveGhostActive = false
    liveGhostFailed = false
    liveGhostGeom = null
    for (const c of [comp, viewComp]) {
      if (!c) continue
      try {
        c.destroy()
      } catch {}
    }
  }

  function createLiveMirror(parent, name) {
    const comp = Qt.createQmlObject(
      `import QtQuick
ShaderEffectSource {
  objectName: "${name}"
  anchors.fill: parent
  live: true
  hideSource: true
  mipmap: true
}`,
      parent,
      `horizon-group-drag-${name}`,
    )
    return comp
  }

  function ensureLiveGhost(paneId, faceHost, viewHost) {
    if (!paneId || !faceHost || !viewHost || effectiveMotion !== 'full') return
    const pane = solved.paneList.find((p) => p.id === paneId)
    const activeTabId = pane ? pane.config.tabs[pane.config.activeTabIndex] : null
    const source = paneFaceNodes.get(paneId)?.item ?? null
    const viewSource = activeTabId ? viewNodes.get(activeTabId)?.item ?? null : null
    if (!pane || !source || !viewSource) return
    if (
      liveGhostComp &&
      liveGhostViewComp &&
      liveGhostHost === faceHost &&
      liveGhostViewHost === viewHost &&
      liveGhostSource === source &&
      liveGhostViewSource === viewSource &&
      liveGhostPaneId === paneId &&
      liveGhostViewId === activeTabId
    ) {
      return
    }
    disposeLiveGhost()
    try {
      const face = createLiveMirror(faceHost, 'drag-live-content')
      face.sourceItem = source
      face.sourceRect = Qt.rect(0, 0, source.width, source.height)
      const view = createLiveMirror(viewHost, 'drag-live-view')
      view.sourceItem = viewSource
      view.sourceRect = Qt.rect(0, 0, viewSource.width, viewSource.height)
      const well = contentRect(pane)
      liveGhostGeom = {
        paneW: pane.w,
        paneH: pane.h,
        x: well.x - pane.x,
        y: well.y - pane.y,
        w: well.w,
        h: well.h,
      }
      liveGhostComp = face
      liveGhostHost = faceHost
      liveGhostSource = source
      liveGhostPaneId = paneId
      liveGhostViewComp = view
      liveGhostViewHost = viewHost
      liveGhostViewSource = viewSource
      liveGhostViewId = activeTabId
      liveGhostActive = true
    } catch (err) {
      disposeLiveGhost()
      liveGhostFailed = true
      console.warn('horizon group drag live preview unavailable:', err?.message ?? err)
    }
  }

  $effect(() => {
    const host = ghostSurfaceNode?.item ?? null
    const faceHost = ghostFaceHostNode?.item ?? null
    const viewHost = ghostViewHostNode?.item ?? null
    const paneId = dragState?.isGroupDrag && dragState.active ? dragState.sourcePaneId : null
    const previewingSource = Boolean(dragPreviewTargets && dragPreviewSourceRect)
    const shouldLive = Boolean(
      host && faceHost && viewHost && paneId && groupGhost && effectiveMotion === 'full' && !previewingSource,
    )
    if (!shouldLive) {
      disposeLiveGhost()
      return
    }
    ensureLiveGhost(paneId, faceHost, viewHost)
  })

  $effect(() => () => disposeLiveGhost())

  function measureStage() {
    if (!stageNode) return
    const sz = getSize(stageNode)
    if (sz.width > 0 && sz.height > 0) {
      if (sz.width !== stageSize.width || sz.height !== stageSize.height) {
        const snapWidth = shouldSnapLayout({ prevWidth: stageSize.width, nextWidth: sz.width })
        stageSize = { width: sz.width, height: sz.height }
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

  function attachPaneFace(paneId) {
    return (node) => {
      paneFaceNodes.set(paneId, node)
      return () => {
        if (paneFaceNodes.get(paneId) === node) paneFaceNodes.delete(paneId)
      }
    }
  }

  function attachGhostSurface(node) {
    ghostSurfaceNode = node
    return () => {
      if (ghostSurfaceNode === node) ghostSurfaceNode = null
    }
  }

  function attachGhostFaceHost(node) {
    ghostFaceHostNode = node
    return () => {
      if (ghostFaceHostNode === node) ghostFaceHostNode = null
    }
  }

  function attachGhostViewHost(node) {
    ghostViewHostNode = node
    return () => {
      if (ghostViewHostNode === node) ghostViewHostNode = null
    }
  }

  function attachViewNode(viewId) {
    return (node) => {
      viewNodes.set(viewId, node)
      return () => {
        if (viewNodes.get(viewId) === node) viewNodes.delete(viewId)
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
    const root = mobileStage ? stackForMobile(config?.root) : config?.root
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

  // Preview targets for other panes while a whole pane is dragged over an edge/center.
  const dragPreviewSourceVisible = $derived(
    Boolean(dragPreviewTargets && dragPreviewSourceRect),
  )
  const renderPaneList = $derived.by(() => {
    if (!dragPreviewTargets && !dragPreviewSourceRect) return solved.paneList
    const sourceId =
      dragPreviewSourceRect && dragState?.isGroupDrag && dragState.active
        ? dragState.sourcePaneId
        : null
    return solved.paneList.map((pane) => {
      if (sourceId && pane.id === sourceId && dragPreviewSourceRect) {
        return {
          ...pane,
          x: dragPreviewSourceRect.x,
          y: dragPreviewSourceRect.y,
          w: dragPreviewSourceRect.w,
          h: dragPreviewSourceRect.h,
        }
      }
      const rect = dragPreviewTargets?.get(pane.id)
      return rect ? { ...pane, x: rect.x, y: rect.y, w: rect.w, h: rect.h } : pane
    })
  })

  // Rendering-side owner map mirrors renderPaneList (logic keeps using viewOwnership).
  const renderViewOwnerMap = $derived.by(() => {
    const ownerMap = new Map()
    for (let i = 0; i < renderPaneList.length; i++) {
      const pane = renderPaneList[i]
      for (let t = 0; t < pane.config.tabs.length; t++) {
        const vid = pane.config.tabs[t]
        ownerMap.set(vid, {
          pane,
          tabIndex: t,
          isActive: t === pane.config.activeTabIndex,
        })
      }
    }
    return ownerMap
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
        gcfg.root,
        { width: Math.max(0, rect.w), height: Math.max(0, rect.h) },
        groupOpts,
      )
      for (let i = 0; i < inner.paneList.length; i++) {
        const gp = inner.paneList[i]
        const well = contentRectForPane(gp, contentOptsForPane(gp))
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
        gcfg.root,
        { width: Math.max(0, rect.w), height: Math.max(0, rect.h) },
        groupOpts,
      )
      for (let j = 0; j < inner.paneList.length; j++) {
        const np = inner.paneList[j]
        const abs = { ...np, x: rect.x + np.x, y: rect.y + np.y, groupId, outerPaneId }
        const well = contentRectForPane(np, contentOptsForPane(np))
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

  function handleClosePaneClick(pane) {
    captureBefore('pointer')
    menuPaneId = null
    onClosePane?.([...pane.config.tabs])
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

  function contentOptsForPane(pane) {
    return {
      panePadding,
      borderWidth,
      tabBarHeight,
      headerGap,
      toolbarHeight: toolbarHeightForPane(pane, viewToolbars, toolbarHeight),
      toolbarSide: 'top',
    }
  }

  function contentRect(pane) {
    return contentRectForPane(pane, contentOptsForPane(pane))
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
      h: tabBarHeight,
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
    next.set(paneId, { x: nx, y: 0, w: at.w, h: tabBarHeight })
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
      activateView: activateViewById,
      addFocusedTab: () => {
        const pane = focusedPaneConfig()
        if (pane) handleAddTabClick(pane.config)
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

  // ── Retiring pane fade-out ghosts (`panesOut`, Layer 0 behind live panes) ──
  function spawnRetiringGhosts(beforePanes, beforeTitles, nextPaneList, cause) {
    const outSpec = resolveAnimationLeaf('panesOut', effectiveMotion, cause)
    if (!outSpec.enabled) return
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
        exiting: false,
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
    }, outSpec.durationMs + GHOST_CLEANUP_GRACE_MS)
  }

  // ── Closing tab exit clones (`tabsOut`, Layer 4) ──
  function spawnTabExitClones(before, nextAllTabs, cause) {
    const outSpec = resolveAnimationLeaf('tabsOut', effectiveMotion, cause)
    if (!outSpec.enabled) return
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
        exiting: false,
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
    }, outSpec.durationMs + GHOST_CLEANUP_GRACE_MS)
  }

  // ── Entering tab animation (`tabsIn`) ──
  function markEnteringTabs(beforeAllTabs, nextAllTabs, cause) {
    const inSpec = resolveAnimationLeaf('tabsIn', effectiveMotion, cause)
    if (!inSpec.enabled) return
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

  // ── Sibling tab FLIP animation (`tabsMove`) ──
  function startTabFlipAnimation(beforeTabLefts, cause) {
    if (flipRaf) {
      cancelFrame(flipRaf)
      flipRaf = 0
    }
    const moveSpec = resolveAnimationLeaf('tabsMove', effectiveMotion, cause, { tabsMove: { durationMs: motionCfg.tabGeometryMs } })
    if (!moveSpec.enabled) {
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
    const startedAt = nowMs()
    const dur = Math.max(1, moveSpec.durationMs)
    const step = () => {
      const raw = Math.min(1, (nowMs() - startedAt) / dur)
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
      flipRaf = requestFrame(step)
    }
    step()
  }

  // ── Interruptible spring active-tab pill (`tabsMove`) ──
  function snapAllActivePills() {
    if (pillRaf) {
      cancelFrame(pillRaf)
      pillRaf = 0
    }
    pillLastTs = 0
    livePillSprings.clear()
    const next = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const rect = measureActiveTabLocalRect(pane)
      if (rect) next.set(pane.id, rect)
    }
    pillRects = next
  }

  function animateActivePills(cause) {
    const moveSpec = resolveAnimationLeaf('tabsMove', effectiveMotion, cause, { tabsMove: { durationMs: motionCfg.tabGeometryMs } })
    const targets = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const rect = measureActiveTabLocalRect(pane)
      if (rect) targets.set(pane.id, rect)
    }
    if (suppressPillGlide || !moveSpec.enabled || pillRects.size === 0) {
      suppressPillGlide = false
      if (pillRaf) {
        cancelFrame(pillRaf)
        pillRaf = 0
      }
      pillLastTs = 0
      livePillSprings.clear()
      pillRects = targets
      return
    }

    const nextImmediate = new Map(pillRects)
    targets.forEach((t, paneId) => {
      if (livePillSprings.has(paneId)) return
      const prev = pillRects.get(paneId)
      if (!prev) {
        nextImmediate.set(paneId, t)
        return
      }
      if (
        Math.abs(prev.x - t.x) > 0.5 ||
        Math.abs(prev.w - t.w) > 0.5 ||
        Math.abs(prev.y - t.y) > 0.5 ||
        Math.abs(prev.h - t.h) > 0.5
      ) {
        livePillSprings.set(paneId, createSpringRectState(prev))
      } else {
        nextImmediate.set(paneId, t)
      }
    })
    for (const id of [...livePillSprings.keys()]) {
      if (!targets.has(id)) livePillSprings.delete(id)
    }
    if (livePillSprings.size === 0) {
      pillRects = targets
      return
    }

    const springParams = springParamsForCurve(moveSpec.curve)
    const step = () => {
      const now = nowMs()
      const dt = pillLastTs > 0 ? (now - pillLastTs) / 1000 : 0.016
      pillLastTs = now
      const curTargets = new Map()
      for (let i = 0; i < solved.paneList.length; i++) {
        const pane = solved.paneList[i]
        const rect = measureActiveTabLocalRect(pane)
        if (rect) curTargets.set(pane.id, rect)
      }
      const next = new Map()
      curTargets.forEach((t, paneId) => {
        const st = livePillSprings.get(paneId)
        if (!st) {
          next.set(paneId, t)
          return
        }
        const res = stepSpringRect(st, t, dt, springParams, 0.35, 2)
        if (res.settled) {
          livePillSprings.delete(paneId)
          next.set(paneId, t)
        } else {
          livePillSprings.set(paneId, res.state)
          next.set(paneId, res.rect)
        }
      })
      pillRects = next
      if (livePillSprings.size === 0) {
        pillRaf = 0
        pillLastTs = 0
        return
      }
      pillRaf = requestFrame(step)
    }
    if (!pillRaf) {
      pillLastTs = nowMs()
      pillRaf = requestFrame(step)
    }
  }

  // ── Blocked min-size split red-border shake (340ms) ──
  function triggerPaneShake(paneId) {
    if (shakeRaf) {
      cancelFrame(shakeRaf)
      shakeRaf = 0
    }
    if (effectiveMotion !== 'full') {
      // Non-full motion: brief red border flash with zero displacement.
      shakeState = { paneId, dx: 0 }
      scheduleTimer(() => {
        if (shakeState?.paneId === paneId) shakeState = null
      }, SHAKE_DURATION_MS)
      return
    }
    const startedAt = nowMs()
    const step = () => {
      const raw = Math.min(1, (nowMs() - startedAt) / SHAKE_DURATION_MS)
      if (raw >= 1) {
        shakeState = null
        shakeRaf = 0
        return
      }
      shakeState = { paneId, dx: computeShakeOffset(raw, 5) }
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

  // ── Floating pane/group drag chassis (source → pointer/target → destination) ──
  function sourcePaneRectFor(group) {
    if (!group) return null
    for (let i = 0; i < solved.paneList.length; i++) {
      const p = solved.paneList[i]
      if (p.config === group) return { x: p.x, y: p.y, w: p.w, h: p.h }
    }
    return null
  }

  function stopDragGhostAnim() {
    if (dragGhostRaf) {
      cancelFrame(dragGhostRaf)
      dragGhostRaf = 0
    }
    dragGhostGoal = null
  }

  function clearGroupGhost() {
    stopDragGhostAnim()
    groupGhost = null
  }

  function stepDragGhostFollow() {
    dragGhostRaf = 0
    if (!dragGhostGoal || !groupGhost) return
    const goal = dragGhostGoal
    const now = nowMs()
    const dtSec = Math.max(0, Math.min(0.05, (now - dragGhostLastTs) / 1000))
    dragGhostLastTs = now
    const res = lerpRect(groupGhost, goal.rect, dtSec, GHOST_LERP_SPEED, 0.5)
    groupGhost = {
      ...res.rect,
      label: goal.label,
      blocked: goal.blocked,
      preview: goal.preview,
      opacity: 1,
    }
    if (!res.settled) dragGhostRaf = requestFrame(stepDragGhostFollow)
  }

  function updateDragGhost(goal, opts = {}) {
    if (!goal || !goal.rect) {
      clearGroupGhost()
      return
    }
    dragGhostGoal = goal
    const direct = Boolean(opts.direct) || effectiveMotion !== 'full'
    if (direct) {
      stopDragGhostAnim()
      groupGhost = { ...goal.rect, label: goal.label, blocked: goal.blocked, preview: goal.preview, opacity: 1 }
      return
    }
    if (!groupGhost) {
      groupGhost = { ...(opts.from ?? goal.rect), label: goal.label, blocked: goal.blocked, preview: goal.preview, opacity: 1 }
    }
    if (!dragGhostRaf) {
      dragGhostLastTs = nowMs()
      dragGhostRaf = requestFrame(stepDragGhostFollow)
    }
  }

  function settleGroupGhost(toRect, opts = {}) {
    const from = groupGhost
      ? { x: groupGhost.x, y: groupGhost.y, w: groupGhost.w, h: groupGhost.h }
      : null
    const label = groupGhost?.label ?? ''
    const preview = Boolean(groupGhost?.preview)
    stopDragGhostAnim()
    if (!from || !toRect || effectiveMotion !== 'full') {
      groupGhost = null
      return
    }
    const startedAt = nowMs()
    const dur = opts.duration ?? DRAG_MORPH_DURATION_MS
    const blocked = Boolean(opts.blocked)
    const step = () => {
      dragGhostRaf = 0
      const raw = Math.min(1, (nowMs() - startedAt) / dur)
      if (raw >= 1) {
        groupGhost = null
        return
      }
      const sample = sampleDragSettle(from, toRect, raw)
      groupGhost = { ...sample.rect, label, blocked, preview, opacity: sample.opacity }
      dragGhostRaf = requestFrame(step)
    }
    step()
  }

  // Frame-0 synchronous fallback from `pendingBefore` so newly mounted/moved panes
  // never flash at their final unclipped rect between microtasks in Qt or Web.
  function resolvePaneClipBox(pane) {
    const preview = dragPreviewPanes.get(pane.id)
    if (preview) return { x: preview.x, y: preview.y, w: preview.w, h: preview.h, active: true }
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
    const preview = dragPreviewViews.get(viewId)
    if (preview) return { x: preview.x, y: preview.y, w: preview.w, h: preview.h, active: true }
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

  // ── Tabs: activation, add, close, split & keyboard ──
  function activateTab(paneConfig, idx, cause = 'pointer') {
    focusedPaneId = paneConfig.id
    if (paneConfig.activeTabIndex === idx) return
    hapticTick('detent')
    pendingRevealPanes.add(paneConfig.id)
    // Keyboard tab switching is tab-local: use the same animated tab path as pointer.
    captureBefore(cause === 'keyboard' ? 'pointer' : cause)
    paneConfig.activeTabIndex = idx
    bumpConfig()
  }

  function handleAddTabClick(paneConfig) {
    focusedPaneId = paneConfig.id
    menuPaneId = null
    pendingRevealPanes.add(paneConfig.id)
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

  // ── Prospective pane reflow while a dragged pane hovers an edge/center ──
  function rectsClose(a, b) {
    return (
      Math.abs(a.x - b.x) < 0.4 &&
      Math.abs(a.y - b.y) < 0.4 &&
      Math.abs(a.w - b.w) < 0.4 &&
      Math.abs(a.h - b.h) < 0.4
    )
  }

  function stopDragPreviewAnim() {
    if (dragPreviewRaf) {
      cancelFrame(dragPreviewRaf)
      dragPreviewRaf = 0
    }
    dragPreviewLastTs = 0
    dragPreviewPaneSprings.clear()
    dragPreviewViewSprings.clear()
    dragPreviewSourceSpring = null
    dragPreviewPanes = new Map()
    dragPreviewViews = new Map()
  }

  function clearDragPreviewNow() {
    stopDragPreviewAnim()
    dragPreviewTargets = null
    dragPreviewGhostRect = null
    dragPreviewKey = ''
    dragPreviewSourceRect = null
  }

  function releaseDragPreview() {
    if (
      !dragPreviewTargets &&
      !dragPreviewSourceRect &&
      !dragPreviewSourceSpring &&
      dragPreviewPaneSprings.size === 0 &&
      dragPreviewViewSprings.size === 0
    ) {
      dragPreviewKey = ''
      return
    }
    dragPreviewTargets = null
    dragPreviewGhostRect = null
    dragPreviewKey = ''
    dragPreviewSourceRect = null
    dragPreviewSourceSpring = null
    if (effectiveMotion !== 'full') {
      clearDragPreviewNow()
      return
    }
    for (const [paneId, current] of [...dragPreviewPanes]) {
      if (dragPreviewPaneSprings.has(paneId)) continue
      const pane = solved.paneList.find((p) => p.id === paneId)
      if (!pane) continue
      if (rectsClose(current, pane)) continue
      dragPreviewPaneSprings.set(paneId, createSpringRectState(current))
    }
    for (const [viewId, current] of [...dragPreviewViews]) {
      if (dragPreviewViewSprings.has(viewId)) continue
      const owner = viewOwnership.ownerMap.get(viewId)
      if (!owner?.pane) continue
      if (rectsClose(current, contentRect(owner.pane))) continue
      dragPreviewViewSprings.set(viewId, createSpringRectState(current))
    }
    const nextPanes = new Map()
    for (const [id, rect] of dragPreviewPanes) if (dragPreviewPaneSprings.has(id)) nextPanes.set(id, rect)
    dragPreviewPanes = nextPanes
    const nextViews = new Map()
    for (const [id, rect] of dragPreviewViews) if (dragPreviewViewSprings.has(id)) nextViews.set(id, rect)
    dragPreviewViews = nextViews
    if (dragPreviewPaneSprings.size === 0 && dragPreviewViewSprings.size === 0) {
      dragPreviewPanes = new Map()
      dragPreviewViews = new Map()
      dragPreviewLastTs = 0
      return
    }
    if (!dragPreviewRaf) {
      dragPreviewLastTs = nowMs()
      dragPreviewRaf = requestFrame(stepDragPreview)
    }
  }

  function stepDragPreview() {
    dragPreviewRaf = 0
    const now = nowMs()
    const dt = dragPreviewLastTs > 0 ? Math.min(0.05, (now - dragPreviewLastTs) / 1000) : 0.016
    dragPreviewLastTs = now
    const moveSpec = resolveAnimationLeaf('panesMove', effectiveMotion, 'pointer')
    const params = springParamsForCurve(moveSpec.curve)
    const activeTargets = dragPreviewTargets
    const nextPanes = new Map(dragPreviewPanes)
    const nextViews = new Map(dragPreviewViews)

    for (const [paneId, pst] of [...dragPreviewPaneSprings]) {
      const pane = solved.paneList.find((p) => p.id === paneId)
      if (!pane) {
        dragPreviewPaneSprings.delete(paneId)
        if (!activeTargets) nextPanes.delete(paneId)
        continue
      }
      const target =
        (activeTargets && activeTargets.get(paneId)) || { x: pane.x, y: pane.y, w: pane.w, h: pane.h }
      const res = stepSpringRect(pst, target, dt, params)
      if (res.settled) {
        dragPreviewPaneSprings.delete(paneId)
        if (activeTargets && activeTargets.has(paneId)) nextPanes.set(paneId, { ...target })
        else nextPanes.delete(paneId)
      } else {
        dragPreviewPaneSprings.set(paneId, res.state)
        nextPanes.set(paneId, { x: res.rect.x, y: res.rect.y, w: res.rect.w, h: res.rect.h })
      }
    }

    for (const [viewId, vst] of [...dragPreviewViewSprings]) {
      const owner = viewOwnership.ownerMap.get(viewId)
      const ownerPane = owner?.pane
      if (!ownerPane) {
        dragPreviewViewSprings.delete(viewId)
        if (!activeTargets) nextViews.delete(viewId)
        continue
      }
      let targetView
      if (activeTargets) {
        const tr = activeTargets.get(ownerPane.id)
        if (!tr) {
          dragPreviewViewSprings.delete(viewId)
          nextViews.delete(viewId)
          continue
        }
        targetView = contentRect({ ...ownerPane, x: tr.x, y: tr.y, w: tr.w, h: tr.h })
      } else {
        targetView = contentRect(ownerPane)
      }
      const res = stepSpringRect(vst, targetView, dt, params)
      if (res.settled) {
        dragPreviewViewSprings.delete(viewId)
        if (activeTargets && activeTargets.has(ownerPane.id)) {
          const tr = activeTargets.get(ownerPane.id)
          nextViews.set(viewId, contentRect({ ...ownerPane, x: tr.x, y: tr.y, w: tr.w, h: tr.h }))
        } else nextViews.delete(viewId)
      } else {
        dragPreviewViewSprings.set(viewId, res.state)
        nextViews.set(viewId, { x: res.rect.x, y: res.rect.y, w: res.rect.w, h: res.rect.h })
      }
    }

    if (dragPreviewSourceSpring && activeTargets && dragPreviewGhostRect) {
      const sres = stepSpringRect(dragPreviewSourceSpring, dragPreviewGhostRect, dt, params)
      if (sres.settled) {
        dragPreviewSourceRect = { ...dragPreviewGhostRect }
        dragPreviewSourceSpring = null
      } else {
        dragPreviewSourceSpring = sres.state
        dragPreviewSourceRect = { x: sres.rect.x, y: sres.rect.y, w: sres.rect.w, h: sres.rect.h }
      }
    }

    dragPreviewPanes = nextPanes
    dragPreviewViews = nextViews
    if (
      dragPreviewPaneSprings.size > 0 ||
      dragPreviewViewSprings.size > 0 ||
      dragPreviewSourceSpring
    ) {
      dragPreviewRaf = requestFrame(stepDragPreview)
    } else {
      dragPreviewLastTs = 0
      if (!dragPreviewTargets) {
        dragPreviewPanes = new Map()
        dragPreviewViews = new Map()
      }
    }
  }

  function applyDragPreviewForHover(hover) {
    if (
      !dragState?.isGroupDrag ||
      dragState.sourceKind !== 'outer' ||
      mobileStage ||
      !hover ||
      hover.blocked ||
      !hover.pane ||
      hover.pane.groupId ||
      (hover.kind !== 'edge' && hover.kind !== 'center')
    ) {
      releaseDragPreview()
      return
    }
    const key = `${dragState.sourcePaneId}|${hover.pane.id}|${hover.kind}|${hover.side ?? ''}`
    if (dragPreviewTargets && dragPreviewKey === key) return
    const layoutSize = {
      width: Math.max(0, stageSize.width - Math.max(0, rightInset)),
      height: stageSize.height,
    }
    const result = computeGroupDragPreview({
      config,
      sourcePaneId: dragState.sourcePaneId,
      hover,
      tabIds: dragState.tabIds,
      activeTabId: dragState.activeTabId,
      layoutSize,
      layoutOpts: {
        gap,
        outerPadding,
        minPaneW: mobileStage ? Math.min(minPaneW, 120) : minPaneW,
        minPaneH: mobileStage ? Math.min(minPaneH, 80) : minPaneH,
        resizerHitSize,
      },
    })
    if (!result) {
      releaseDragPreview()
      return
    }
    if (effectiveMotion !== 'full') {
      if (dragPreviewRaf) {
        cancelFrame(dragPreviewRaf)
        dragPreviewRaf = 0
      }
      dragPreviewLastTs = 0
      dragPreviewPaneSprings.clear()
      dragPreviewViewSprings.clear()
      dragPreviewPanes = new Map()
      dragPreviewViews = new Map()
      dragPreviewKey = key
      dragPreviewTargets = result.targets
      dragPreviewGhostRect = result.ghostRect
      dragPreviewSourceSpring = null
      dragPreviewSourceRect = { ...result.ghostRect }
      return
    }

    if (!dragPreviewSourceRect) {
      const srcPane = solved.paneList.find((p) => p.id === dragState.sourcePaneId)
      const initial =
        groupGhost && groupGhost.preview === false
          ? { x: groupGhost.x, y: groupGhost.y, w: groupGhost.w, h: groupGhost.h }
          : srcPane
            ? { x: srcPane.x, y: srcPane.y, w: srcPane.w, h: srcPane.h }
            : { ...result.ghostRect }
      dragPreviewSourceRect = initial
      dragPreviewSourceSpring = rectsClose(initial, result.ghostRect)
        ? null
        : createSpringRectState(initial)
    } else if (!dragPreviewSourceSpring && !rectsClose(dragPreviewSourceRect, result.ghostRect)) {
      dragPreviewSourceSpring = createSpringRectState(dragPreviewSourceRect)
    }

    dragPreviewKey = key
    dragPreviewTargets = result.targets
    dragPreviewGhostRect = result.ghostRect

    const nextPanes = new Map(dragPreviewPanes)
    const nextViews = new Map(dragPreviewViews)
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const target = result.targets.get(pane.id)
      if (!target) continue
      const current = dragPreviewPanes.get(pane.id) ?? { x: pane.x, y: pane.y, w: pane.w, h: pane.h }
      if (!dragPreviewPaneSprings.has(pane.id)) {
        if (!rectsClose(current, target)) {
          dragPreviewPaneSprings.set(pane.id, createSpringRectState(current))
          nextPanes.set(pane.id, current)
        }
      } else if (!nextPanes.has(pane.id)) {
        nextPanes.set(pane.id, current)
      }
      const activeId = pane.config.tabs[pane.config.activeTabIndex]
      if (!activeId) continue
      const targetView = contentRect({ ...pane, x: target.x, y: target.y, w: target.w, h: target.h })
      const currentView = dragPreviewViews.get(activeId) ?? contentRect(pane)
      if (!dragPreviewViewSprings.has(activeId)) {
        if (!rectsClose(currentView, targetView)) {
          dragPreviewViewSprings.set(activeId, createSpringRectState(currentView))
          nextViews.set(activeId, currentView)
        }
      } else if (!nextViews.has(activeId)) {
        nextViews.set(activeId, currentView)
      }
    }
    dragPreviewPanes = nextPanes
    dragPreviewViews = nextViews
    if (
      (dragPreviewPaneSprings.size > 0 || dragPreviewViewSprings.size > 0 || dragPreviewSourceSpring) &&
      !dragPreviewRaf
    ) {
      dragPreviewLastTs = nowMs()
      dragPreviewRaf = requestFrame(stepDragPreview)
    }
  }

  function cancelTabDrag(opts) {
    const current = dragState
    const optsObj = opts && typeof opts === 'object' && !opts.currentTarget ? opts : {}
    const shouldSettle = Boolean(
      !optsObj.discard &&
      !optsObj.skipSettle &&
      current?.isGroupDrag &&
      current.active &&
      groupGhost &&
      effectiveMotion === 'full',
    )
    let settleRect = optsObj.settleTo ?? null
    if (shouldSettle && !settleRect) {
      settleRect = sourcePaneRectFor(current.sourceGroup)
    }
    if (activeDragCapture) {
      releasePointerCapture(activeDragCapture.node, activeDragCapture.pointerId)
      activeDragCapture = null
    }
    if (isPinOverlay) onPinDragCancel?.()
    dragState = null
    updateGhostTarget(null)
    if (!optsObj.keepPreview) releaseDragPreview()
    if (shouldSettle && settleRect) {
      settleGroupGhost(settleRect, {
        blocked: Boolean(optsObj.blocked),
        duration: optsObj.duration,
      })
    } else {
      clearGroupGhost()
    }
  }

  function onGroupGripPointerDown(ev, pane) {
    if (pane.config.locked || !stageNode) return
    const target = ev.currentTarget
    const pt = pointOf(ev)
    const gripRect = getRect(target)
    const stageRect = getRect(stageNode)
    const payload = groupDragPayload(pane)
    focusedPaneId = pane.id
    menuPaneId = null
    clearGroupGhost()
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
      grabPaneX: pt.x - stageRect.x - pane.x,
      grabPaneY: pt.y - stageRect.y - pane.y,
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
    if (isPinOverlay) {
      const outsideStage =
        pt.x < stageRect.x || pt.x > stageRect.x + stageRect.width || pt.y < stageRect.y || pt.y > stageRect.y + stageRect.height
      if (outsideStage && onPinDragMove) {
        if (dragState.isGroupDrag && active) {
          const srcPane = solved.paneList.find((p) => p.config === dragState.sourceGroup)
          if (srcPane) {
            const label = dragState.sourceGroup.tabs[paneActiveIndex(dragState.sourceGroup)] ?? 'Group'
            ensureLiveGhost(
              dragState.sourcePaneId,
              ghostFaceHostNode?.item ?? null,
              ghostViewHostNode?.item ?? null,
            )
            updateDragGhost(
              {
                rect: dragChassisTargetRect(
                  srcPane,
                  dragState.grabPaneX ?? dragState.grabOffsetX ?? 0,
                  dragState.grabPaneY ?? dragState.grabOffsetY ?? 0,
                  { x: px, y: py },
                  null,
                ),
                label,
                blocked: false,
                preview: false,
              },
              { from: { x: srcPane.x, y: srcPane.y, w: srcPane.w, h: srcPane.h }, direct: true },
            )
          }
        }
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
      toolbarHeight: (pane) => toolbarHeightForPane(pane, viewToolbars, toolbarHeight),
      toolbarSide: 'top',
      gap,
      minPaneW,
      minPaneH,
      canDropSide: () => true,
      measureTabStrip: measureTabStripInStage,
    })
    if (dragState.isGroupDrag && hover && hover.pane && isInvalidGroupTarget(dragState.sourceGroup, hover.pane, groupLayouts)) {
      hover = { ...hover, blocked: true }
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
    if (dragState.isGroupDrag) {
      const srcPane = solved.paneList.find((p) => p.config === dragState.sourceGroup)
      if (active && srcPane) {
        const label = dragState.sourceGroup.tabs[paneActiveIndex(dragState.sourceGroup)] ?? 'Group'
        const preview = Boolean(hover && (hover.kind === 'edge' || hover.kind === 'center'))
        ensureLiveGhost(
          dragState.sourcePaneId,
          ghostFaceHostNode?.item ?? null,
          ghostViewHostNode?.item ?? null,
        )
        applyDragPreviewForHover(hover)
        const chassisHover =
          preview && dragPreviewGhostRect && hover
            ? { ...hover, ghostRect: dragPreviewGhostRect }
            : hover
        updateDragGhost(
          {
            rect: dragChassisTargetRect(
              srcPane,
              dragState.grabPaneX ?? dragState.grabOffsetX ?? 0,
              dragState.grabPaneY ?? dragState.grabOffsetY ?? 0,
              { x: px, y: py },
              chassisHover,
            ),
            label,
            blocked: Boolean(hover?.blocked),
            preview,
          },
          { from: { x: srcPane.x, y: srcPane.y, w: srcPane.w, h: srcPane.h }, direct: !preview },
        )
      }
      updateGhostTarget(hover && hover.kind === 'tabbar' ? hover.ghostRect : null)
    } else {
      updateGhostTarget(hover ? hover.ghostRect : null)
    }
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
      toolbarHeight: (pane) => toolbarHeightForPane(pane, viewToolbars, toolbarHeight),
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
        cancelTabDrag({ discard: true })
        onPinDragEnd(current.lastClientX, current.lastClientY, {
          sourceGroup: current.sourceGroup,
          tabIds: [...current.tabIds],
          activeTabId: current.activeTabId,
        })
        return
      }
    }
    const hadPreview = Boolean(dragPreviewTargets)
    const previewGhostRect = dragPreviewGhostRect
    const willLand = Boolean(
      current.active && current.hover && !current.hover.blocked && config?.root,
    )
    const settleOpts =
      current.isGroupDrag && current.active
        ? willLand
          ? {
              settleTo: previewGhostRect ?? dragLandingRect(current.hover, gap),
              blocked: false,
              keepPreview: hadPreview,
              skipSettle: hadPreview,
            }
          : { blocked: Boolean(current.hover?.blocked) }
        : { discard: true }
    cancelTabDrag(settleOpts)
    if (current.isGroupDrag) {
      liveAnnouncement = !current.active || !current.hover
        ? 'Group move cancelled'
        : current.hover.blocked
          ? 'Group move blocked'
          : 'Group moved'
    }
    if (!current.active || !current.hover || !config?.root) {
      if (hadPreview) clearDragPreviewNow()
      return
    }
    if (current.hover.blocked) {
      shakeTargetPane(current.hover.pane)
      return
    }
    const targetIsGroup = Boolean(current.hover.pane.groupId)
    if (current.sourceKind !== 'group' && !targetIsGroup) {
      if (hadPreview) {
        // The other panes are already at their post-drop rects; skip the
        // old-layout reflow so they do not jump back before settling.
        pendingBefore = null
        const res = commitDropHover({
          config,
          source: current.sourceGroup,
          hover: current.hover,
          tabIds: current.tabIds,
          activeTabId: current.activeTabId,
        })
        if (res.committed) bumpConfig()
        clearDragPreviewNow()
        return
      }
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
    if (hadPreview) clearDragPreviewNow()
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
    menuPaneId = null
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
      max: rz.maxRatio,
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
  oncontextmenu={(ev) => emitContextMenu(ev, { region: 'workspace' })}>
  <!-- Layer 0: Retiring pane fade-out ghosts (chrome-only, behind live panes) -->
  {#each retiringGhosts as g (g.key)}
    <box
      objectName={`retiring-ghost-${g.paneId}`}
      x={g.x}
      y={g.y}
      width={g.w}
      height={g.h}
      class={`absolute pointer-events-none rounded-[10px] border overflow-hidden transition duration-150 ease-out ${isGlass ? `border-[${HL_GLASS.borderLayer2}] bg-[${HL_GLASS.layer2}]` : 'border-[var(--hl-frame)]/40 bg-[var(--hl-layer2)]'} ${g.exiting ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}`}>
      <box class="px-2 py-2">
        <text class="text-xs text-[var(--hl-muted)]">{g.title}</text>
      </box>
    </box>
  {/each}

  <!-- Layer 1: Flat keyed panes (Translate + Clip outer wrapper, final-size inner card) -->
  {#each renderPaneList as pane (pane.id)}
    {@const pClip = resolvePaneClipBox(pane)}
    {@const isShaking = shakeState && shakeState.paneId === pane.id}
    {@const shakeDx = isShaking ? shakeState.dx : 0}
    {@const px = (pClip ? pClip.x : pane.x) + shakeDx}
    {@const py = pClip ? pClip.y : pane.y}
    {@const pw = pClip ? pClip.w : pane.w}
    {@const ph = pClip ? pClip.h : pane.h}
    {@const pill = pillRects.get(pane.id)}
    {@const activeTabId = pane.config.tabs[pane.config.activeTabIndex]}
    {@const activeIsGroup = Boolean(activeTabId && groupLayouts[activeTabId])}
    {@const activeIsDragging = Boolean(
      dragState && dragState.active && activeTabId && dragState.tabIds.indexOf(activeTabId) !== -1,
    )}
    {@const isPaneEntering = isPaneEnteringNow(pane.id)}
    {@const paneFocused = effectiveFocusedPaneId === pane.id}
    {@const isPreviewSource = Boolean(
      dragPreviewSourceVisible &&
        dragPreviewSourceRect &&
        dragState?.isGroupDrag &&
        dragState.active &&
        dragState.sourcePaneId === pane.id,
    )}
    {@const well = contentRect(pane)}
    {@const viewToolbar = toolbarForPane(pane, viewToolbars)}
    {@const faceBg = isGlass ? HL_GLASS.layer2 : HL.layer2}
    {@const faceBorder = isShaking
      ? 'border-[var(--hl-tone-danger)]'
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
    {@const wellClass = `absolute rounded border ${wellBorder} ${isGlass
      ? paneFocused ? `bg-[${HL_GLASS.layer3}]` : `bg-[${HL_GLASS.layer3Dim}]`
      : paneFocused ? 'bg-[var(--hl-layer3)]' : 'bg-[var(--hl-well-dim)]'}`}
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
      class={`absolute rounded-[10px] overflow-hidden transition-opacity duration-150 ease-out ${isPreviewSource ? 'z-[8000]' : ''} ${isPaneEntering ? 'opacity-0' : dragState?.isGroupDrag && dragState.active && dragState.sourceGroup === pane.config && (groupGhost?.preview || groupGhost?.blocked) && !liveGhostActive && !isPreviewSource ? 'opacity-55' : 'opacity-100'}`}
      x={px}
      y={py}
      width={pw}
      height={ph}
      onpointerenter={() => { if (!dragState) focusedPaneId = pane.id }}
      onpointerdown={() => { focusedPaneId = pane.id; menuPaneId = null }}
      oncontextmenu={(ev) => emitContextMenu(ev, { region: 'pane', paneId: pane.id, tabId: activeTabId })}>
      <box
        {@attach attachPaneFace(pane.id)}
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
            class={wellClass} />
        {/if}
        {#if isLitRim}
          <box
            objectName={`pane-rim-${pane.id}`}
            class={`absolute top-0 left-2 right-2 h-px pointer-events-none bg-[${rimTopColor}]`} />
        {/if}
        <box
          {@attach attachTabBar(pane.id)}
          objectName={`tabbar-${pane.id}`}
          x={panePadding}
          y={panePadding}
          width={Math.max(0, pane.w - (borderWidth + panePadding) * 2)}
          height={tabBarHeight}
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
                class={`absolute z-0 pointer-events-none rounded border ${wellBorder} transition-opacity duration-100 ${isGlass ? `bg-[${HL_GLASS.tabActiveBg}]` : 'bg-[var(--hl-tab-active-bg)]'} ${activeIsDragging ? 'opacity-40' : 'opacity-100'}`} />
            {/if}
            <box
              {@attach attachTabStrip(pane.id)}
              objectName={`tabs-${pane.id}`}
              role="tablist"
              class={`relative z-1 flex flex-row items-center gap-1 ${tabHClass} shrink-0 ${scrollX > 0.5 ? `translate-x-[-${scrollX.toFixed(2)}px]` : ''}`}>
              {#each pane.config.tabs as tabId, idx (tabId)}
                {@const isActive = idx === pane.config.activeTabIndex}
                {@const isCollapsed = collapseAllTabs || (collapseInactiveTabs && (!isActive || collapseActiveTab))}
                {@const tabTitle = viewTitle(tabId)}
                {@const longTitle = tabTitle.length > 16}
                {@const isDraggingThis = Boolean(dragState && dragState.active && dragState.tabIds.indexOf(tabId) !== -1)}
                {@const isEntering = enteringTabs.has(tabId)}
                {@const flipDx = tabFlipDx.get(pane.id + ':' + tabId) ?? 0}
                {@const tabRest = isGlass
                  ? `bg-transparent border-[${HL_GLASS.borderSubtle}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
                  : 'bg-transparent border-[var(--hl-frame)]/35 hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}
                {@const isGroupTab = Boolean(groupLayouts[tabId])}
                {@const fadePct = isEntering ? 0 : isDraggingThis ? 30 : 100}
                <box
                  {@attach attachTabEl(pane.id, tabId)}
                  objectName={`tab-${tabId}`}
                  role="tab"
                  aria-selected={isActive}
                  tabindex={isActive ? 0 : -1}
                  class={`group relative z-1 flex flex-row items-center ${tabHClass} shrink-0 rounded border cursor-grab overflow-hidden ${isCollapsed ? `justify-center gap-0 px-0 ${tabWClass}` : 'gap-[6px] px-2 max-w-[168px]'} ${isActive ? 'bg-transparent border-transparent' : tabRest} ${isDraggingThis ? 'border-dashed border-[var(--hl-accent)]' : flipDx !== 0 ? `translate-x-[${flipDx}px]` : `transition duration-${effectiveHoverMs} ease-out`} ${isEntering ? 'scale-90 -translate-x-1.5' : 'scale-100'} opacity-${fadePct}`}
                  onpointerdown={(ev) => onTabPointerDown(ev, pane, tabId)}
                  onpointermove={onTabPointerMove}
                  onpointerup={onTabPointerUp}
                  onpointercancel={cancelTabDrag}
                  onkeydown={(ev) => onTabKeyDown(ev, pane, idx, tabId)}
                  oncontextmenu={(ev) => emitContextMenu(ev, { region: 'tab', paneId: pane.id, tabId })}>
                  <icon name={viewIcon(tabId)} class={`w-3 h-3 shrink-0 text-[${isGroupTab ? 'var(--hl-tone-success)' : 'var(--hl-accent)'}]`} />
                  {#if !isCollapsed}
                    <text
                      objectName={`tab-label-${tabId}`}
                      class={`text-xs font-medium ${longTitle ? 'truncate max-w-[112px]' : ''} ${isActive ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)] group-hover:text-[var(--hl-fg)]'}`}>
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
            class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border shrink-0 ${menuPaneId === pane.id ? `bg-[${isGlass ? HL_GLASS.layer3hover : HL.layer3hover}] border-[${isGlass ? HL_GLASS.borderHover : HL.frame}]/65` : `border-transparent ${barHover}`}`}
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
              objectName={`pane-close-${pane.id}`}
              class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border border-transparent shrink-0 ${PRESS_ICON_MOTION} hover:bg-[var(--hl-tone-danger)]/18 hover:border-[var(--hl-tone-danger)]/55`}
              onclick={() => handleClosePaneClick(pane)}>
              <icon name="x" class="w-3 h-3 text-[var(--hl-muted)]" />
            </button>
          {/if}
        </box>
        {#if viewToolbar && toolbarHeight > 0}
          <ViewToolbar
            objectName={`pane-toolbar-${pane.id}`}
            toolbar={viewToolbar}
            height={toolbarHeight}
            x={panePadding}
            y={panePadding + tabBarHeight + headerGap}
            width={Math.max(0, pane.w - (borderWidth + panePadding) * 2)}
            {material}
            onAction={(actionId) => onToolbarAction?.(activeTabId, actionId)} />
        {/if}
      </box>
    </box>
  {/each}

  <!-- Layer 2: Flat keyed view hosts across outer panes + nested groups (m:1) -->
  {#each renderedViewIds as viewId (viewId)}
    {@const owner = renderViewOwnerMap.get(viewId)}
    {@const nested = nestedLeafViews.get(viewId)}
    {@const isNestedLeaf = !owner && Boolean(nested)}
    {@const rect = isNestedLeaf ? nested.rect : owner ? contentRect(owner.pane) : { x: 0, y: 0, w: 0, h: 0 }}
    {@const vClip = isNestedLeaf ? null : resolveViewClipBox(viewId, owner, rect)}
    {@const isShaking = !isNestedLeaf && owner && shakeState && shakeState.paneId === owner.pane.id}
    {@const shakeDx = isShaking ? shakeState.dx : 0}
    {@const isViewPaneEntering = !isNestedLeaf && Boolean(owner && isPaneEnteringNow(owner.pane.id))}
    {@const isGroupView = !isNestedLeaf && Boolean(groupLayouts[viewId])}
    {@const viewVisible = isNestedLeaf ? nested.visible : Boolean(owner && owner.isActive)}
    {@const wrapperClass = isNestedLeaf
      ? `absolute overflow-hidden rounded ${viewVisible ? '' : 'hidden'}`
      : `absolute overflow-hidden transition-opacity duration-150 ease-out ${isGroupView ? 'rounded-[10px]' : 'rounded'} ${isViewPaneEntering ? 'opacity-0' : 'opacity-100'}${viewVisible ? '' : ' hidden'}`}
    <box
      {@attach attachViewNode(viewId)}
      objectName={isNestedLeaf ? `group-view-${viewId}` : `view-${viewId}`}
      x={(vClip ? vClip.x : rect.x) + shakeDx}
      y={vClip ? vClip.y : rect.y}
      width={vClip ? vClip.w : rect.w}
      height={vClip ? vClip.h : rect.h}
      class={wrapperClass}>
      <box class="absolute" x={0} y={0} width={rect.w} height={rect.h}>
        {#if isGroupView}
          <GroupContent
            groupId={viewId}
            config={groupLayouts[viewId]}
            {motion}
            {motionOptions}
            width={rect.w}
            height={rect.h}
            {material}
            {rim}
            {viewToolbars}
            {toolbarHeight}
            {onToolbarAction}
            {collapseInactiveTabs}
            {collapseAllTabs}
            {groupLayouts}
            groupFocusMap={nestedFocusByGroup}
            onGroupFocusChange={(gid, pid) => setGroupFocus(gid, pid)}
            {viewTitles}
            {viewIcons}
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
            onContextMenu={(info) => onContextMenu?.({ ...info, scope: contextScope })} />
        {:else}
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

  <box
    objectName="group-drag-live-overlay"
    class="absolute z-[7999] pointer-events-none rounded-[10px] overflow-hidden"
    x={groupGhost ? groupGhost.x : 0}
    y={groupGhost ? groupGhost.y : 0}
    width={groupGhost ? groupGhost.w : 0}
    height={groupGhost ? groupGhost.h : 0}
    visible={!dragPreviewSourceVisible && liveGhostActive && Boolean(groupGhost)}>
    {#if liveGhostActive && isGlass && backdropSrc && groupGhost}
      <image
        src={backdropSrc}
        x={-groupGhost.x - backdropOriginX}
        y={-groupGhost.y - backdropOriginY}
        width={backdropWidth}
        height={backdropHeight}
        class="absolute object-cover pointer-events-none blur-2xl saturate-150 contrast-106" />
      <box
        class={`absolute pointer-events-none bg-[${HL_GLASS.layer1}]`}
        x={0}
        y={0}
        width={groupGhost.w}
        height={groupGhost.h} />
    {/if}
    <box
      {@attach attachGhostFaceHost}
      objectName="group-drag-live-host"
      class="absolute overflow-hidden rounded-[9px]"
      x={1}
      y={1}
      width={Math.max(0, (groupGhost ? groupGhost.w : 0) - 2)}
      height={Math.max(0, (groupGhost ? groupGhost.h : 0) - 2)} />
    <box
      {@attach attachGhostViewHost}
      objectName="group-drag-live-view-host"
      class="absolute overflow-hidden rounded"
      x={liveGhostWell.x}
      y={liveGhostWell.y}
      width={liveGhostWell.w}
      height={liveGhostWell.h} />
  </box>
  {#if groupGhost}
    <box
      {@attach attachGhostSurface}
      objectName="group-drag-ghost"
      visible={!dragPreviewSourceVisible}
      x={groupGhost.x}
      y={groupGhost.y}
      width={groupGhost.w}
      height={groupGhost.h}
      opacity={groupGhost.opacity ?? 1}
      class={`absolute z-[8000] pointer-events-none rounded-[10px] border overflow-hidden px-2 py-1 ${groupGhost.blocked
        ? `border-[var(--hl-tone-danger)] ${liveGhostActive ? 'bg-transparent' : 'bg-[var(--hl-tone-danger)]/16'}`
        : groupGhost.preview
          ? liveGhostActive
            ? 'border-[var(--hl-accent)] bg-transparent'
            : 'border-[var(--hl-accent)] bg-[var(--hl-accent)]/16'
          : liveGhostActive
            ? 'border-[var(--hl-accent)] bg-transparent'
            : ghostFallbackReady
              ? isGlass
                ? 'border-[var(--hl-accent)] bg-[var(--hl-tab-active-bg)]/88'
                : 'border-[var(--hl-accent)] bg-[var(--hl-tab-active-bg)]'
              : 'border-transparent bg-transparent'}`}>
      {#if !liveGhostActive && ghostFallbackReady}
        <text class="text-[11px] font-medium text-[var(--hl-fg)]">{groupGhost.label}</text>
      {/if}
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
      onpointerup={onResizerPointerUp}
      onpointercancel={onResizerPointerUp}
      ondblclick={() => onResizerDoubleClick(rz)}
      onkeydown={(ev) => onResizerKeyDown(ev, rz)}>
      <box class={`rounded-full bg-[var(--hl-accent)] ${isHoriz ? `w-0.5 ${tabHClass}` : `h-0.5 ${tabWClass}`} ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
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
    {@const canH = mp ? canSplitRect(mp, 'right', { gap, outerPadding, minPaneW, minPaneH }) : false}
    {@const canV = mp ? canSplitRect(mp, 'bottom', { gap, outerPadding, minPaneW, minPaneH }) : false}
    {@const menuX = mp ? Math.max(4, mp.x + mp.w - 7 - 184) : 0}
    {@const menuY = mp ? Math.min(mp.y + tabBarHeight + 11, Math.max(4, stageSize.height - 128)) : 0}
    <box
      objectName="pane-menu"
      x={menuX}
      y={menuY}
      width={184}
      class={`absolute z-[9000] flex flex-col p-1 rounded-lg border overflow-hidden ${isGlass ? `border-[${HL_GLASS.borderHover}] bg-[var(--hl-popover)]/82` : 'border-[var(--hl-frame)]/65 bg-[var(--hl-popover)]'}`}>
      <!-- H / V split actions moved here from the view cards. -->
      <button
        objectName="pane-menu-split-right"
        class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
        onclick={() => { const vid = menuActiveId; menuPaneId = null; handleSplitFromView(vid, 'right') }}>
        <text class="text-xs text-[var(--hl-fg)]">Split H</text>
        <text class={`text-[10px] font-mono ${canH ? 'text-[var(--hl-muted)]' : 'text-[var(--hl-tone-danger)]'}`}>{canH ? 'right' : 'min'}</text>
      </button>
      <button
        objectName="pane-menu-split-down"
        class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
        onclick={() => { const vid = menuActiveId; menuPaneId = null; handleSplitFromView(vid, 'down') }}>
        <text class="text-xs text-[var(--hl-fg)]">Split V</text>
        <text class={`text-[10px] font-mono ${canV ? 'text-[var(--hl-muted)]' : 'text-[var(--hl-tone-danger)]'}`}>{canV ? 'down' : 'min'}</text>
      </button>
      {#if onUngroupTabs && mp && mp.config.tabs.length > 1}
        {@const canUngroup = canH || canV}
        <button
          objectName="pane-menu-ungroup"
          class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const pid = mp.id; menuPaneId = null; onUngroupTabs(pid) }}>
          <text class={`text-xs ${canUngroup ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)]'}`}>Ungroup Tabs</text>
          <text class={`text-[10px] font-mono ${canUngroup ? 'text-[var(--hl-muted)]' : 'text-[var(--hl-tone-danger)]'}`}>{canUngroup ? `${mp.config.tabs.length} tabs` : 'min'}</text>
        </button>
      {/if}
      <box class={`h-px my-1 mx-0.5 ${isGlass ? `bg-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-frame)]/35'}`} />
      {#if mp}
        <button
          objectName="pane-menu-move-left"
          class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const pid = mp.id; menuPaneId = null; movePaneGroup(pid, -1) }}>
          <text class="text-xs text-[var(--hl-fg)]">Move Group Left</text>
          <text class="text-[10px] font-mono text-[var(--hl-muted)]">alt+shift+←</text>
        </button>
        <button
          objectName="pane-menu-move-right"
          class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const pid = mp.id; menuPaneId = null; movePaneGroup(pid, 1) }}>
          <text class="text-xs text-[var(--hl-fg)]">Move Group Right</text>
          <text class="text-[10px] font-mono text-[var(--hl-muted)]">alt+shift+→</text>
        </button>
        <button
          objectName="pane-menu-new-tab"
          class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const pc = mp.config; menuPaneId = null; handleAddTabClick(pc) }}>
          <text class="text-xs text-[var(--hl-fg)]">New Tab</text>
          <text class="text-[10px] font-mono text-[var(--hl-muted)]">+</text>
        </button>
        {#if !isPinOverlay && onPinActiveTab}
          <button
            objectName="pane-menu-pin"
            class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
            onclick={() => { const pid = mp.id; const vid = menuActiveId; menuPaneId = null; onPinActiveTab(pid, vid) }}>
            <text class="text-xs text-[var(--hl-fg)]">Pin Active Tab</text>
            <text class="text-[10px] font-mono text-[var(--hl-muted)]">⌥⇧P</text>
          </button>
        {/if}
        {#if isPinOverlay && onUnpinActive}
          <button
            objectName="pane-menu-unpin"
            class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
            onclick={() => { const pid = mp.id; const vid = menuActiveId; menuPaneId = null; onUnpinActive(pid, vid) }}>
            <text class="text-xs text-[var(--hl-fg)]">Unpin Active Tab</text>
          </button>
        {/if}
      {/if}
      {#if onNewGroupTab}
        <button
          objectName="pane-menu-new-group"
          class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => handleNewGroupTabClick(mp)}>
          <text class="text-xs text-[var(--hl-fg)]">New Group Tab</text>
          <text class="text-[10px] font-mono text-[var(--hl-muted)]">nested</text>
        </button>
      {/if}
      <box class={`h-px my-1 mx-0.5 ${isGlass ? `bg-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-frame)]/35'}`} />
      <button
        objectName="pane-menu-close"
        class="flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] hover:bg-[var(--hl-tone-danger)]/18"
        onclick={() => handleClosePaneClick(mp)}>
        <text class="text-xs text-[var(--hl-tone-danger)]">Close Pane</text>
      </button>
    </box>
  {/if}

  <!-- Layer 4: Closing tab exit clones, gliding drop ghost, and floating drag chip -->
  {#each tabExitClones as c (c.key)}
    <box
      objectName={`tab-exit-clone-${c.tabId}`}
      x={c.x}
      y={c.y}
      width={c.w}
      height={c.h}
      class={`absolute pointer-events-none flex flex-row items-center px-2 rounded border transition duration-150 ease-out ${isGlass ? (c.wasActive ? `bg-[${HL_GLASS.tabActiveBg}] ${wellBorder}` : `bg-[${HL_GLASS.layer3muted}] border-[${HL_GLASS.borderSubtle}]`) : (c.wasActive ? `bg-[var(--hl-tab-active-bg)] ${wellBorder}` : 'bg-[var(--hl-layer3muted)] border-[var(--hl-frame)]/35')} ${c.exiting ? 'opacity-0 scale-90' : 'opacity-100 scale-100'}`}>
      <text class={`text-xs font-medium ${c.wasActive ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)]'}`}>{c.title}</text>
    </box>
  {/each}

  {#if dragState && dragState.active}
    {#if dragState.hover && ghostPos && (!dragState.isGroupDrag || dragState.hover.kind === 'tabbar')}
      {@const h = dragState.hover}
      <box
        objectName="drop-ghost"
        x={ghostPos.x}
        y={ghostPos.y}
        width={ghostPos.w}
        height={ghostPos.h}
        class={`absolute pointer-events-none ${h.kind === 'tabbar' ? 'bg-[var(--hl-accent)] rounded-sm' : h.blocked ? 'rounded border border-[var(--hl-tone-danger)] bg-[var(--hl-tone-danger)]/16' : 'rounded border border-[var(--hl-accent)] bg-[var(--hl-accent)]/16'}`} />
    {/if}
    {#if !dragState.isGroupDrag}
      <box
        objectName="drag-chip"
        x={dragState.px - dragState.grabOffsetX}
        y={dragState.py - dragState.grabOffsetY}
        class={`absolute pointer-events-none rounded border px-2 py-1 opacity-95 ${isGlass ? `border-[${HL_GLASS.borderHover}] bg-[${HL_GLASS.tabActiveBg}]` : 'border-[var(--hl-frame)]/65 bg-[var(--hl-tab-active-bg)]'}`}>
        <text class="text-xs font-medium text-[var(--hl-fg)]">{viewTitle(dragState.activeTabId)}</text>
      </box>
    {/if}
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
