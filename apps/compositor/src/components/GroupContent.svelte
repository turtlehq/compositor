<script>
  import { untrack } from 'svelte'
  import { getRect, onWheelOver, pointOf, releasePointerCapture, setPointerCapture } from '#platform'
  import {
    canSplitRect,
    cloneConfig,
    computeLayoutRects,
    computeTabFlipDeltas,
    ensureTabGroupIds,
    removeViewFromLayout,
    resolveEffectiveMotion,
    splitNewPaneInLayout,
    toggleMaximizedView,
  } from '@turtle.tech/compositor'
  import { easeTab, formulaSheetRevision, subscribeFormulaSheet } from '../motion/formula-sheet.js'
  import { onMotionChange, prefersReducedMotion } from '@turtle/svelte-qml/theme/motion.js'
  import { tick as hapticTick } from '@turtle/svelte-qml/haptics.js'
  import { classifyWheel, retargetDestination, sampleWheelScroll, wheelDurationMs, wheelShouldHandle } from '../motion/scroll-motion.js'
  import {
    resolveTabMotion,
    createTabSlideTrack,
    tabCloseFrame,
    tabEnterFrame,
    tabFlipFrame,
    TAB_CLOSE_CLEANUP_GRACE_MS,
    TAB_CLOSE_SCALE_DELTA,
    TAB_ENTER_OFFSET_PX,
    TAB_ENTER_SCALE,
    TAB_FLIP_THRESHOLD_PX,
    TAB_PILL_DRAG_OPACITY,
    TAB_PILL_OPACITY_MS,
  } from '../motion/tab-motion.js'
  import { effectivePaneRoot, paneFullscreenActive } from '../layout/pane-fullscreen.js'
  import { HL_GLASS, HL_NESTED, HORIZON_METRICS, MOTION } from '../theme/palette.js'
  import GroupContentRecursive from './GroupContent.svelte'
  import ViewSidebar from './ViewSidebar.svelte'
  import ViewToolbar from './ViewToolbar.svelte'
  import { createPaneChromeController } from '../controllers/pane-chrome-controller.svelte.js'
  import {
    TAB_COUNTER_PAD,
    maskAlphaColor,
    measurePaneTabLayout,
    overflowCountsFor,
    computeRevealScroll,
    nextStepScrollTarget
  } from '../layout/tab-strip-layout.js'
  import { computeResizeJunctions } from '../layout/junctions.js'
  import { createClock } from '../model/clock-helpers.js'
  import { resolveViewTitle, resolveViewIcon, resolveViewFavicon } from '../model/view-meta.js'
  import { createResizeController } from '../controllers/resize-controller.svelte.js'
  import { createTabPillController } from '../controllers/tab-pill-controller.svelte.js'

  // Nested Group tab content: a full Horizon layout instance inside the outer
  // pane's content well. Panes step one surface notch lighter than the parent L2.
  let {
    groupId,
    config,
    width = 600,
    height = 400,
    material = 'glass',
    rim = 'hairline',
    motion = 'full',
    motionOptions = null,
    collapseInactiveTabs = true,
    collapseAllTabs = false,
    groupLayouts = {},
    groupFocusMap = {},
    viewToolbars = {},
    viewSidebars = {},
    toolbarHeight = HORIZON_METRICS.toolbarHeight,
    tabBarHeight = HORIZON_METRICS.tabBarHeight,
    onToolbarAction,
    onToolbarNavigate,
    onRequestClosePane,
    onSidebarAction,
    onSidebarToggle,
    sidebarOpenState = null,
    onSidebarOpenStateChange = null,
    onSidebarPresenceChange = null,
    viewTitles = {},
    viewIcons = {},
    viewFavicons = {},
    onGroupConfigChange,
    onGroupAllocateView,
    onGroupClose,
    onGroupPinView,
    onNewGroupTab,
    onOuterFocus,
    onGroupFocusChange,
    nodeRegistry = null,
    onGroupTabDragStart,
    onTabDragMove,
    onTabDragUp,
    onTabDragCancel,
    onContextMenu,
    activeDragTabIds = null,
    clock = null,
    onNestedSlides = null,
  } = $props()

  // Optional virtual clock (deterministic keyframe capture); browser/Qt default to real time.
  const {
    nowMs,
    requestFrame,
    cancelFrame,
    setTimeout: clockSetTimeout,
    clearTimeout: clockClearTimeout,
    scheduleTimer,
    clearTimers
  } = createClock(() => clock)

  const PANE_MENU_WIDTH = 232

  let localSidebarOpenState = $state(new Map())
  const openMap = $derived(sidebarOpenState ?? localSidebarOpenState)
  function updateSidebarOpenState(next) {
    if (onSidebarOpenStateChange) onSidebarOpenStateChange(next)
    else localSidebarOpenState = next
  }

  function emitSidebarPresence(map) {
    if (!onSidebarPresenceChange) return
    const out = new Map()
    map.forEach((entry, key) => out.set(key, entry))
    onSidebarPresenceChange(groupId, out)
  }

  const chrome = createPaneChromeController({
    getViewToolbars: () => viewToolbars,
    getViewSidebars: () => viewSidebars,
    getToolbarHeight: () => toolbarHeight,
    getTabBarHeight: () => tabBarHeight,
    getMetrics: () => HORIZON_METRICS,
    getKeyPrefix: () => `group:${groupId}:`,
    getOpenMap: () => openMap,
    setOpenMap: updateSidebarOpenState,
    onSidebarToggle: (viewId, side, next, paneId) => onSidebarToggle?.(viewId, side, next, paneId),
    onSidebarPresenceChange: emitSidebarPresence,
    nowMs,
    requestFrame,
    cancelFrame
  })

  // Immediately clear live tab animations when effectiveMotion drops below 'full'.
  $effect(() => {
    const eff = effectiveMotion
    const sr = systemReduced
    if (eff !== 'full' || sr) {
      untrack(() => {
        stopTabAnimations()
        snapAllNestedPills()
      })
    }
  })

  $effect(() => {
    const panes = solved.paneList
    const durationMs = Number.isFinite(Number(motionCfg.tabGeometryMs)) ? Math.max(0, Number(motionCfg.tabGeometryMs)) : MOTION.tabGeometryMs
    const curveName = motionCfg.tabCurve
    const snap = effectiveMotion !== 'full' || systemReduced || durationMs <= 0
    viewSidebars
    sidebarOpenState
    openMap
    untrack(() => chrome.reconcileSidebars(panes, { durationMs, curveName, snap }))
  })

  let rootNode = null
  let focusedPaneId = $state(null)
  let menuPaneId = $state(null)
  const resizer = createResizeController({
    getRootNode: () => rootNode,
    getGap: () => HORIZON_METRICS.gap,
    onBeforeDown: () => {
      menuPaneId = null
    },
    onLiveResize: () => {
      onGroupConfigChange?.(groupId, { ...config })
    },
    onEqualize: () => {
      onGroupConfigChange?.(groupId, { ...config })
    }
  })

  // Nested tab overflow (same ghost counters + gradient mask as the outer strip).
  const nestedStripNodes = new Map()
  const nestedViewportNodes = new Map()
  const nestedTabNodes = new Map()
  const nestedFadeNodes = new Map()
  const nestedFadeEffects = new Map()
  let nestedOverflow = $state(new Map())
  let pendingReveal = new Set()
  let overflowBootstrapped = false
  let scrollRaf = 0
  const nestedWheelPending = new Map()
  let systemReduced = $state(prefersReducedMotion())
  const effectiveMotion = $derived(resolveEffectiveMotion(motion, systemReduced))
  const motionCfg = $derived({
    tabGeometryMs: Number.isFinite(Number(motionOptions?.tabGeometryMs)) ? Number(motionOptions?.tabGeometryMs) : MOTION.tabGeometryMs,
    hoverMs: Number.isFinite(Number(motionOptions?.hoverMs)) ? Number(motionOptions?.hoverMs) : MOTION.hoverMs,
    tabCurve: motionOptions?.tabCurve ?? MOTION.tabCurve,
    slideCurve: motionOptions?.slideCurve ?? MOTION.slideCurve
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
  let pendingBefore = $state(null)
  let stableBefore = null
  let cloneSeq = 0
  let nestedEntering = $state(new Map())
  let tabExitClones = $state([])
  let tabFlipDx = $state(new Map())
  let snapRetryCount = 0
  const pills = createTabPillController({
    getPaneList: () => solved.paneList,
    measureActiveRect: (pane) => measureNestedActiveTabLocalRect(pane),
    getTabMotion: () => tabMotion,
    getCollapseInactiveTabs: () => collapseInactiveTabs,
    recoverMissingPrev: (prevRects, before) => {
      if (prevRects.size >= solved.paneList.length) return prevRects
      let patched = null
      for (let i = 0; i < solved.paneList.length; i++) {
        const pane = solved.paneList[i]
        if (prevRects.has(pane.id)) continue
        const prevTabs = before.paneTabs.get(pane.id)
        const prevIdx = before.activeIndices.get(pane.id)
        const prevActive = prevTabs ? prevTabs[prevIdx] : null
        const rect = measureNestedTabRect(pane, prevActive)
        if (!rect) continue
        if (!patched) patched = new Map(prevRects)
        patched.set(pane.id, rect)
      }
      return patched ?? prevRects
    },
    onAfterSnap: (next, api) => {
      // Nested panes can mount before their tab nodes are measurable; retry a
      // few frames so every pane gets a pill (otherwise the first switch snaps).
      if (next.size < solved.paneList.length && snapRetryCount < 8) {
        snapRetryCount += 1
        scheduleTimer(() => {
          if (!api.hasActiveTweens && api.size < solved.paneList.length) api.snapAll()
          else if (api.size >= solved.paneList.length) snapRetryCount = 0
        }, 16)
      } else if (next.size >= solved.paneList.length) {
        snapRetryCount = 0
      }
    },
    nowMs,
    requestFrame,
    cancelFrame
  })
  let tabSlides = $state(new Map())
  const tabSlideTrack = createTabSlideTrack({
    now: nowMs,
    requestFrame,
    cancelFrame,
    setTimeout: clockSetTimeout,
    clearTimeout: clockClearTimeout,
    onChange: (next) => { tabSlides = next },
    onPublish: () => publishNestedSlides(),
  })
  let enterRaf = 0
  let closeRaf = 0
  let flipRaf = 0

  const isGlass = $derived(material === 'glass')
  const isLitRim = $derived(rim === 'lit')
  // Active nested tabs and the L3 well beneath them share one hairline border.
  const wellBorder = $derived(isGlass ? `border-[${HL_GLASS.borderSubtle}]` : 'border-[var(--hl-frame)]/35')
  const gripHClass = `h-[${HORIZON_METRICS.tabBarHeight}px]`
  const gripWClass = `w-[${HORIZON_METRICS.tabBarHeight}px]`
  const nestedLayer2 = $derived(isGlass ? HL_NESTED.glass.layer2 : HL_NESTED.solid.layer2)
  const nestedLayer3 = $derived(isGlass ? HL_NESTED.glass.layer3 : HL_NESTED.solid.layer3)
  const nestedLayer3Dim = $derived(isGlass ? HL_NESTED.glass.layer3Dim : HL_NESTED.solid.layer3Dim)
  const nestedTabActive = $derived(isGlass ? HL_NESTED.glass.tabActiveBg : HL_NESTED.solid.tabActiveBg)
  const barHover = $derived(
    isGlass
      ? `hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
      : 'hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'
  )
  const menuOpenLook = $derived(
    isGlass
      ? `bg-[${HL_GLASS.layer3hover}] border-[${HL_GLASS.borderHover}]`
      : 'bg-[var(--hl-layer3hover)] border-[var(--hl-frame)]/65'
  )

  const effectiveRoot = $derived(effectivePaneRoot(config, groupLayouts))

  const solved = $derived.by(() => {
    if (!config?.root) return { paneList: [], resizers: [] }
    ensureTabGroupIds(config.root)
    return computeLayoutRects(
      effectiveRoot,
      { width: Math.max(0, width), height: Math.max(0, height) },
      {
        gap: HORIZON_METRICS.gap,
        outerPadding: 0,
        minPaneW: HORIZON_METRICS.groupMinW,
        minPaneH: HORIZON_METRICS.groupMinH,
        resizerHitSize: HORIZON_METRICS.resizerHitSize,
      }
    )
  })

  // Omnidirectional resize where perpendicular nested gutters meet 3+ panes.
  const junctions = $derived.by(() =>
    computeResizeJunctions(solved.resizers, solved.paneList, {
      tolerance: Math.max(HORIZON_METRICS.gap / 2 + 1, 2)
    })
  )

  const effectiveFocusedPaneId = $derived.by(() => {
    const list = solved.paneList
    const external = groupFocusMap[groupId]
    if (external) {
      for (let i = 0; i < list.length; i++) if (list[i].id === external) return external
    }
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

  const viewEntries = $derived.by(() => {
    const out = []
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const rect = chrome.contentRect(pane)
      for (let t = 0; t < pane.config.tabs.length; t++) {
        out.push({
          viewId: pane.config.tabs[t],
          pane,
          rect,
          isActive: t === pane.config.activeTabIndex,
        })
      }
    }
    return out
  })

  $effect(() => {
    const sig =
      solved.paneList
        .map(
          (p) =>
            `${p.id}:${Math.round(p.w)}x${Math.round(p.h)}:${p.config.activeTabIndex}:${p.config.tabs.join(',')}`
        )
        .join('|') + `|${Math.round(width)}x${Math.round(height)}`
    void sig
    scheduleTimer(() => {
      const revealIds = pendingReveal
      pendingReveal = new Set()
      if (!overflowBootstrapped) {
        overflowBootstrapped = true
        for (let i = 0; i < solved.paneList.length; i++) revealIds.add(solved.paneList[i].id)
      }
      refreshNestedOverflow(revealIds)
    }, 0)
  })

  $effect(() => {
    nestedOverflow
    updateNestedFadeMasks()
  })

  // Consume snapshots after frame-0 render and drive tab-row animations.
  $effect(() => {
    const _sig =
      solved.paneList
        .map(
          (p) =>
            `${p.id}:${Math.round(p.x)}:${Math.round(p.y)}:${Math.round(p.w)}:${Math.round(p.h)}:${p.config.activeTabIndex}:${p.config.tabs.join(',')}`
        )
        .join('|') + `|${Math.round(width)}x${Math.round(height)}`
    void _sig

    const before = untrack(() => pendingBefore)
    if (before) {
      untrack(() => handleNestedTabTransition(before))
      return
    }
    untrack(() => {
      if (resizer.isAnyActive) {
        scheduleTimer(() => pills.snapAll(), 0)
        return
      }
      if (!stableBefore) {
        scheduleTimer(() => {
          stableBefore = snapshotNestedState('pointer')
          pills.snapAll()
        }, 0)
        return
      }
      const panes = solved.paneList
      const nextAllTabs = new Set()
      for (let i = 0; i < panes.length; i++) {
        const pane = panes[i]
        for (let t = 0; t < pane.config.tabs.length; t++) nextAllTabs.add(pane.config.tabs[t])
      }
      const tabsChanged = nestedTabsChanged(stableBefore, panes, nextAllTabs)
      const activeChanged = nestedActiveChanged(stableBefore, panes)
      const geometryChanged = nestedPaneGeometryChanged(stableBefore, panes)
      if (tabsChanged || activeChanged || geometryChanged) {
        handleNestedTabTransition(stableBefore)
        return
      }
      scheduleTimer(() => {
        if (pills.size === 0 || pills.size !== panes.length) pills.snapAll()
      }, 0)
    })
  })

  $effect(() => {
    const panes = solved.paneList
    const durationMs = Number.isFinite(Number(motionCfg.tabGeometryMs)) ? Math.max(0, Number(motionCfg.tabGeometryMs)) : MOTION.tabGeometryMs
    const curveName = motionCfg.tabCurve
    const snap = effectiveMotion !== 'full' || systemReduced || durationMs <= 0
    viewToolbars
    viewSidebars
    toolbarHeight
    tabBarHeight
    untrack(() => chrome.reconcileBars(panes, { durationMs, curveName, snap }))
  })

  function attachRoot(node) {
    rootNode = node
    const offMotion = onMotionChange(() => {
      systemReduced = prefersReducedMotion()
    })
    return () => {
      offMotion?.()
      if (rootNode === node) rootNode = null
      if (scrollRaf) {
        cancelFrame(scrollRaf)
        scrollRaf = 0
      }
      chrome.cancel()
      stopTabAnimations()
      clearTimers()
      for (const paneId of [...nestedFadeEffects.keys()]) disposeNestedFade(paneId)
    }
  }

  function attachStrip(paneId) {
    return (node) => {
      nestedStripNodes.set(paneId, node)
      if (nodeRegistry) nodeRegistry.tabStripNodes.set(paneId, node)
      return () => {
        if (nestedStripNodes.get(paneId) === node) nestedStripNodes.delete(paneId)
        if (nodeRegistry && nodeRegistry.tabStripNodes.get(paneId) === node) nodeRegistry.tabStripNodes.delete(paneId)
      }
    }
  }

  function attachTab(paneId, tabId) {
    const key = paneId + ':' + tabId
    return (node) => {
      nestedTabNodes.set(key, node)
      if (nodeRegistry) nodeRegistry.tabNodes.set(key, node)
      return () => {
        if (nestedTabNodes.get(key) === node) nestedTabNodes.delete(key)
        if (nodeRegistry && nodeRegistry.tabNodes.get(key) === node) nodeRegistry.tabNodes.delete(key)
      }
    }
  }

  const nestedViewportAttachers = new Map()
  function attachViewport(paneId) {
    let fn = nestedViewportAttachers.get(paneId)
    if (!fn) {
      fn = (node) => {
        nestedViewportNodes.set(paneId, node)
        const offWheel = onWheelOver(node, (ev) => handleNestedTabWheel(paneId, ev))
        return () => {
          offWheel?.()
          if (nestedViewportNodes.get(paneId) === node) nestedViewportNodes.delete(paneId)
        }
      }
      nestedViewportAttachers.set(paneId, fn)
    }
    return fn
  }

  // Overflowing nested strip: wheel scrolls the strip (never switches tabs).
  // Fitting strip: preserve vertical-wheel tab switching.
  const nestedTabWheelAt = new Map()
  function handleNestedTabWheel(paneId, ev) {
    const entry = nestedOverflow.get(paneId)
    let dx = ev.deltaX || 0
    let dy = ev.deltaY || 0
    if (ev.shiftKey && Math.abs(dx) < 0.01) {
      dx = dy
      dy = 0
    }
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
        nestedWheelPending.set(paneId, dest)
        setNestedScroll(paneId, dest)
        return
      }
      const basePending = nestedWheelPending.has(paneId) ? nestedWheelPending.get(paneId) : entry.scrollX
      const nextPending = retargetDestination({ current: entry.scrollX, pending: basePending, deltaPx: wheel.deltaPx, maxScroll: entry.maxScroll })
      nestedWheelPending.set(paneId, nextPending)
      animateWheelNested(paneId, nextPending)
      return
    }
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
    if (now - (nestedTabWheelAt.get(paneId) ?? 0) < 95) return
    nestedTabWheelAt.set(paneId, now)
    const next = Math.max(0, Math.min(pane.config.tabs.length - 1, pane.config.activeTabIndex + (dy > 0 ? 1 : -1)))
    if (next !== pane.config.activeTabIndex) activateTab(pane, next)
  }

  function animateWheelNested(paneId, to) {
    const entry = nestedOverflow.get(paneId)
    if (!entry) return
    const from = entry.scrollX
    if (Math.abs(to - from) < 0.5) {
      setNestedScroll(paneId, to)
      return
    }
    if (effectiveMotion !== 'full') {
      nestedWheelPending.set(paneId, to)
      setNestedScroll(paneId, to)
      return
    }
    if (scrollRaf) {
      cancelFrame(scrollRaf)
      scrollRaf = 0
    }
    const dur = wheelDurationMs(to - from)
    const startedAt = nowMs()
    const step = () => {
      if (!rootNode) {
        scrollRaf = 0
        return
      }
      const sample = sampleWheelScroll({ from, to, elapsedMs: nowMs() - startedAt, durationMs: dur })
      setNestedScroll(paneId, sample.x)
      if (!sample.done) scrollRaf = requestFrame(step)
      else {
        scrollRaf = 0
        setNestedScroll(paneId, to)
      }
    }
    step()
  }

  function attachFadeMask(paneId) {
    return (node) => {
      nestedFadeNodes.set(paneId, node)
      return () => {
        if (nestedFadeNodes.get(paneId) === node) {
          nestedFadeNodes.delete(paneId)
          disposeNestedFade(paneId)
        }
      }
    }
  }

  function disposeNestedFade(paneId) {
    const entry = nestedFadeEffects.get(paneId)
    if (!entry) return
    nestedFadeEffects.delete(paneId)
    try {
      if (entry.node?.item) {
        entry.node.item.layer.effect = null
        entry.node.item.layer.enabled = false
      }
      entry.comp?.destroy?.()
    } catch {}
  }

  function updateNestedFadeMasks() {
    for (const [paneId, node] of nestedFadeNodes) {
      const item = node?.item
      if (!item) continue
      const ov = nestedOverflow.get(paneId)
      const w = item.width || 0
      const h = item.height || 0
      if (!ov || w <= 1 || h <= 1 || (ov.leftCount === 0 && ov.rightCount === 0)) {
        disposeNestedFade(paneId)
        continue
      }
      const fadeL = ov.leftCount > 0
      const fadeR = ov.rightCount > 0
      const key = `${Math.round(w)}x${Math.round(h)}:${fadeL ? 1 : 0}${fadeR ? 1 : 0}`
      const existing = nestedFadeEffects.get(paneId)
      if (existing && existing.key === key) continue
      const F = 58
      const stops = []
      if (fadeL) {
        stops.push([0, 0], [Math.min(24, w), 0.14], [Math.min(42, w), 0.62], [Math.min(F, w), 1])
      } else stops.push([0, 1])
      if (fadeR) {
        stops.push([Math.max(w - F, 0), 1], [Math.max(w - 42, 0), 0.62], [Math.max(w - 24, 0), 0.14], [w, 0])
      } else stops.push([w, 1])
      stops.sort((a, b) => a[0] - b[0])
      const merged = []
      for (let i = 0; i < stops.length; i++) {
        const pos = Math.max(0, Math.min(1, stops[i][0] / Math.max(1, w)))
        if (merged.length && Math.abs(merged[merged.length - 1][0] - pos) < 0.0001) {
          merged[merged.length - 1] = [pos, stops[i][1]]
        } else merged.push([pos, stops[i][1]])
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
        const comp = Qt.createQmlObject(qml, item, `horizon-group-tab-fade-${paneId}`)
        if (existing) disposeNestedFade(paneId)
        item.layer.enabled = true
        item.layer.effect = comp
        nestedFadeEffects.set(paneId, { key, comp, node })
      } catch (err) {
        console.warn('horizon group tab fade mask unavailable:', err?.message ?? err)
      }
    }
  }

  // ── Nested tab-row motion (pill, FLIP, entering, closing, content slide) ──
  // Mirrors the outer Stage contract with the same resolver/frames so every
  // tab-row animation shares the content slide duration and curve.
  function measureNestedTabLefts() {
    const byPane = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const stripNode = nestedStripNodes.get(pane.id)
      if (!stripNode) continue
      const sr = getRect(stripNode)
      const lefts = new Map()
      for (let t = 0; t < pane.config.tabs.length; t++) {
        const tid = pane.config.tabs[t]
        const tn = nestedTabNodes.get(pane.id + ':' + tid)
        if (!tn) continue
        const tr = getRect(tn)
        lefts.set(tid, tr.x - sr.x)
      }
      byPane.set(pane.id, lefts)
    }
    return byPane
  }

  function measureNestedTabRects() {
    const out = new Map()
    const rootRect = rootNode ? getRect(rootNode) : null
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const vpNode = nestedViewportNodes.get(pane.id)
      const vpRect = vpNode ? getRect(vpNode) : null
      if (!vpRect) continue
      for (let t = 0; t < pane.config.tabs.length; t++) {
        const tid = pane.config.tabs[t]
        const tn = nestedTabNodes.get(pane.id + ':' + tid)
        if (!tn) continue
        const tr = getRect(tn)
        out.set(tid, {
          paneId: pane.id,
          wasActive: t === pane.config.activeTabIndex,
          x: tr.x - vpRect.x,
          y: tr.y - vpRect.y,
          rootX: tr.x - (rootRect ? rootRect.x : 0),
          rootY: tr.y - (rootRect ? rootRect.y : 0),
          w: tr.width,
          h: tr.height,
          title: resolveViewTitle(viewTitles, tid),
        })
      }
    }
    return out
  }

  function measureNestedActiveTabLocalRect(pane) {
    const activeId = pane.config.tabs[pane.config.activeTabIndex]
    if (!activeId) return null
    const stripNode = nestedStripNodes.get(pane.id)
    const tn = nestedTabNodes.get(pane.id + ':' + activeId)
    return measureNestedTabRect(pane, activeId)
  }

  function measureNestedTabRect(pane, tabId) {
    if (!tabId) return null
    const stripNode = nestedStripNodes.get(pane.id)
    const tn = nestedTabNodes.get(pane.id + ':' + tabId)
    if (!stripNode || !tn) return null
    const sr = getRect(stripNode)
    const tr = getRect(tn)
    if (tr.width <= 0 || tr.height <= 0) return null
    const scrollX = nestedOverflow.get(pane.id)?.scrollX ?? 0
    return {
      x: tr.x - sr.x - scrollX,
      y: 0,
      w: tr.width,
      h: chrome.tabbarHeight(pane),
    }
  }

  function snapshotNestedState(cause = 'pointer') {
    const paneRects = new Map()
    const paneTabs = new Map()
    const activeIndices = new Map()
    const allTabs = new Set()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      paneRects.set(pane.id, { x: pane.x, y: pane.y, w: pane.w, h: pane.h })
      paneTabs.set(pane.id, [...pane.config.tabs])
      activeIndices.set(pane.id, pane.config.activeTabIndex)
      for (let t = 0; t < pane.config.tabs.length; t++) allTabs.add(pane.config.tabs[t])
    }
    return {
      cause,
      width: Math.max(0, width),
      height: Math.max(0, height),
      paneRects,
      paneTabs,
      activeIndices,
      allTabs,
      tabLefts: measureNestedTabLefts(),
      tabRects: measureNestedTabRects(),
    }
  }

  function captureBefore(cause = 'pointer') {
    pendingBefore = snapshotNestedState(cause)
  }

  function isNestedTabDragging(tabId) {
    if (!tabId || !activeDragTabIds) return false
    if (typeof activeDragTabIds.has === 'function') return activeDragTabIds.has(tabId)
    if (Array.isArray(activeDragTabIds)) return activeDragTabIds.indexOf(tabId) !== -1
    return false
  }

  function handleNestedTabTransition(before) {
    if (!before) return
    const panes = solved.paneList
    const nextAllTabs = new Set()
    for (let i = 0; i < panes.length; i++) {
      const pane = panes[i]
      for (let t = 0; t < pane.config.tabs.length; t++) nextAllTabs.add(pane.config.tabs[t])
    }
    const tabsChanged = nestedTabsChanged(before, panes, nextAllTabs)
    const activeChanged = nestedActiveChanged(before, panes)
    const geometryChanged = nestedPaneGeometryChanged(before, panes)
    // External mutations (e.g. context-menu New Tab) bypass activateTab/add-tab
    // handlers, so start the reveal-underneath slide for any active change where
    // the outgoing view still exists in the pane.
    if (activeChanged) {
      for (let i = 0; i < panes.length; i++) {
        const pane = panes[i]
        const prevTabs = before.paneTabs.get(pane.id)
        const prevIdx = before.activeIndices.get(pane.id)
        const prevActive = prevTabs ? prevTabs[prevIdx] : null
        const nextActive = pane.config.tabs[pane.config.activeTabIndex]
        if (!prevActive || !nextActive || prevActive === nextActive) continue
        const fromIdx = pane.config.tabs.indexOf(prevActive)
        if (fromIdx === -1) continue
        const existing = tabSlides.get(pane.id)
        if (existing && existing.fromViewId === prevActive && existing.toViewId === nextActive) continue
        startNestedTabSlide(pane, fromIdx, pane.config.activeTabIndex)
      }
    }
    const baselineAfter = snapshotNestedState('pointer')
    if (tabsChanged) {
      spawnNestedTabExitClones(before, nextAllTabs, before.cause)
      markNestedEntering(before.allTabs, panes, before.cause)
    }
    pendingBefore = null
    stableBefore = baselineAfter
    scheduleTimer(() => {
      if (tabsChanged) startNestedTabFlipAnimation(before, before.cause)
      if (geometryChanged && !tabsChanged && !pills.hasActiveTweens) pills.snapAll()
      if (tabsChanged || activeChanged) pills.animate(before.cause, before)
      else if (pills.size === 0) pills.snapAll()
    }, 0)
  }

  function nestedActiveChanged(before, panes) {
    if (before.activeIndices.size !== panes.length) return true
    for (let i = 0; i < panes.length; i++) {
      const pane = panes[i]
      if (before.activeIndices.get(pane.id) !== pane.config.activeTabIndex) return true
    }
    return false
  }

  function nestedTabsChanged(before, panes, nextAllTabs) {
    if (before.allTabs.size !== nextAllTabs.size) return true
    for (const tid of before.allTabs) {
      if (!nextAllTabs.has(tid)) return true
    }
    if (before.paneTabs.size !== panes.length) return true
    for (let i = 0; i < panes.length; i++) {
      const pane = panes[i]
      const prev = before.paneTabs.get(pane.id)
      if (!prev || prev.length !== pane.config.tabs.length) return true
      for (let t = 0; t < prev.length; t++) {
        if (prev[t] !== pane.config.tabs[t]) return true
      }
    }
    return false
  }

  function nestedPaneGeometryChanged(before, panes) {
    if (before.width !== Math.max(0, width) || before.height !== Math.max(0, height)) return true
    if (before.paneRects.size !== panes.length) return true
    for (let i = 0; i < panes.length; i++) {
      const pane = panes[i]
      const prev = before.paneRects.get(pane.id)
      if (!prev) return true
      if (
        Math.abs(prev.x - pane.x) > 0.5 ||
        Math.abs(prev.y - pane.y) > 0.5 ||
        Math.abs(prev.w - pane.w) > 0.5 ||
        Math.abs(prev.h - pane.h) > 0.5
      ) {
        return true
      }
    }
    return false
  }

  function stopTabAnimations() {
    if (flipRaf) {
      cancelFrame(flipRaf)
      flipRaf = 0
    }
    pills.cancel()
    if (enterRaf) {
      cancelFrame(enterRaf)
      enterRaf = 0
    }
    if (closeRaf) {
      cancelFrame(closeRaf)
      closeRaf = 0
    }
    nestedEntering = new Map()
    tabExitClones = []
    tabFlipDx = new Map()
    tabSlideTrack.stop()
    pendingBefore = null
  }

  // Closing tab clones live inside each pane's tab viewport (clipped like Stage).
  function stepNestedTabExitClones() {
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
    if (animating) closeRaf = requestFrame(stepNestedTabExitClones)
  }

  function spawnNestedTabExitClones(before, nextAllTabs, cause) {
    if (structuralSnap || tabMotion.snap) return
    const durationMs = tabMotion.closeMs
    if (durationMs <= 0) return
    const now = nowMs()
    const spawned = []
    before.tabRects.forEach((info, tabId) => {
      if (nextAllTabs.has(tabId)) return
      if (info.w <= 0 || info.h <= 0) return
      spawned.push({
        key: `${info.paneId}:${tabId}:${++cloneSeq}`,
        tabId,
        paneId: info.paneId,
        x: info.x,
        y: info.y,
        rootX: info.rootX,
        rootY: info.rootY,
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
    if (!closeRaf) closeRaf = requestFrame(stepNestedTabExitClones)
  }

  // Entering tabs scale/fade/offset in with the resolved tab duration/curve.
  function stepNestedEntering() {
    enterRaf = 0
    if (nestedEntering.size === 0) return
    const now = nowMs()
    const next = new Map()
    let animating = false
    nestedEntering.forEach((entry, key) => {
      const frame = tabEnterFrame(now - entry.startedAt, entry.durationMs, entry.curveName)
      if (frame.done) return
      animating = true
      next.set(key, { ...entry, eased: frame.eased })
    })
    nestedEntering = next
    if (animating) enterRaf = requestFrame(stepNestedEntering)
  }

  function markNestedEntering(beforeAllTabs, panes, cause) {
    if (structuralSnap || tabMotion.snap) return
    const added = []
    for (let i = 0; i < panes.length; i++) {
      const pane = panes[i]
      for (let t = 0; t < pane.config.tabs.length; t++) {
        const tid = pane.config.tabs[t]
        if (!beforeAllTabs.has(tid)) added.push({ key: pane.id + ':' + tid })
      }
    }
    if (added.length === 0) return
    const now = nowMs()
    const next = new Map(nestedEntering)
    for (let i = 0; i < added.length; i++) {
      next.set(added[i].key, {
        startedAt: now,
        durationMs: tabMotion.durationMs,
        curveName: tabMotion.curveName,
        eased: 0,
      })
    }
    nestedEntering = next
    if (!enterRaf) enterRaf = requestFrame(stepNestedEntering)
  }

  // Sibling FLIP for create/close/reorder/cross-pane changes (1px threshold).
  function startNestedTabFlipAnimation(before, cause) {
    if (flipRaf) {
      cancelFrame(flipRaf)
      flipRaf = 0
    }
    if (structuralSnap || tabMotion.snap) {
      tabFlipDx = new Map()
      return
    }
    const nextTabLefts = measureNestedTabLefts()
    const startDeltas = new Map()
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const prevL = before.tabLefts.get(pane.id)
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

  // Nested leaves render in Stage's flat view layer (for m:1 across groups), and
  // nested groups render inside this group's host. Report every outgoing slide
  // upward so Stage can move leaf hosts and raise the host that clips a
  // sliding-out nested group above the incoming leaf host.
  function publishNestedSlides() {
    if (!onNestedSlides) return
    const out = new Map()
    tabSlides.forEach((slide) => {
      if (!slide) return
      out.set(slide.fromViewId, {
        outgoingPx: slide.outgoingPx,
        durationMs: slide.durationMs,
        curveName: slide.curveName,
        startedAt: slide.startedAt,
      })
    })
    onNestedSlides(groupId, out)
  }

  // Plane content slide: outgoing host on top, incoming at rest underneath.
  function startNestedTabSlide(pane, fromIdx, toIdx) {
    if (!pane) return
    const fromViewId = pane.config.tabs[fromIdx]
    const toViewId = pane.config.tabs[toIdx]
    if (!fromViewId || !toViewId || fromViewId === toViewId) return
    const dir = Math.sign(toIdx - fromIdx) || 1
    tabSlideTrack.start({
      paneId: pane.id,
      fromViewId,
      toViewId,
      travelPx: chrome.contentRect(pane).w,
      dir,
      durationMs: tabMotion.durationMs,
      curveName: tabMotion.curveName,
      snap: tabMotion.snap,
    })
  }

  function refreshNestedOverflow(revealIds) {
    if (!config?.root || !rootNode) return
    let next = nestedOverflow
    const seen = new Set()
    const revealAnims = []
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const m = measurePaneTabLayout(pane, nestedViewportNodes, nestedTabNodes, getRect, HORIZON_METRICS.tabGap)
      if (!m) continue
      seen.add(pane.id)
      const prev = nestedOverflow.get(pane.id)
      let scrollX = prev ? prev.scrollX : 0
      scrollX = Math.max(0, Math.min(m.maxScroll, scrollX))
      if (revealIds && revealIds.has(pane.id)) {
        const target = computeRevealScroll(pane, m, scrollX)
        if (prev && Math.abs(target - scrollX) > 0.5) revealAnims.push([pane.id, target])
        else scrollX = target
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
            Math.abs(t.w - m.tabs[idx].w) < 0.25
        )
      if (!same) {
        if (next === nestedOverflow) next = new Map(nestedOverflow)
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
    for (const id of [...nestedOverflow.keys()]) {
      if (!seen.has(id)) {
        if (next === nestedOverflow) next = new Map(nestedOverflow)
        next.delete(id)
      }
    }
    if (next !== nestedOverflow) nestedOverflow = next
    for (const [paneId, target] of revealAnims) animateNestedScroll(paneId, target)
  }

  function setNestedScroll(paneId, scrollX) {
    const entry = nestedOverflow.get(paneId)
    if (!entry) return
    const clamped = Math.max(0, Math.min(entry.maxScroll, scrollX))
    const c = overflowCountsFor(entry.tabs, entry.viewportW, clamped)
    const next = new Map(nestedOverflow)
    next.set(paneId, { ...entry, scrollX: clamped, leftCount: c.left, rightCount: c.right })
    nestedOverflow = next
  }

  function animateNestedScroll(paneId, targetX) {
    const entry = nestedOverflow.get(paneId)
    if (!entry) return
    const from = entry.scrollX
    const to = Math.max(0, Math.min(entry.maxScroll, targetX))
    if (Math.abs(to - from) < 0.5) return
    nestedWheelPending.set(paneId, to)
    if (scrollRaf) {
      cancelFrame(scrollRaf)
      scrollRaf = 0
    }
    const dur = effectiveMotion === 'full' ? 160 : 0
    const startedAt = nowMs()
    const step = () => {
      if (!rootNode) {
        scrollRaf = 0
        return
      }
      const raw = dur > 0 ? Math.min(1, (nowMs() - startedAt) / dur) : 1
      setNestedScroll(paneId, from + (to - from) * easeTab(raw))
      if (raw < 1) scrollRaf = requestFrame(step)
      else {
        scrollRaf = 0
        setNestedScroll(paneId, to)
      }
    }
    step()
  }

  function handleTabPointerDown(ev, pane, idx, tabId) {
    activateTab(pane, idx)
    onGroupTabDragStart?.(groupId, ev, pane, tabId)
  }

  function findPaneNode(node, id) {
    if (!node) return null
    if (Array.isArray(node.tabs)) return node.id === id ? node : null
    if (Array.isArray(node.views)) {
      for (let i = 0; i < node.views.length; i++) {
        const hit = findPaneNode(node.views[i], id)
        if (hit) return hit
      }
    }
    return null
  }

  function ownerOf(viewId) {
    for (let i = 0; i < viewEntries.length; i++) {
      if (viewEntries[i].viewId === viewId) return viewEntries[i]
    }
    return null
  }

  function emitGroupContextMenu(ev, info) {
    ev.preventDefault?.()
    ev.stopPropagation?.()
    onContextMenu?.({ ...info, groupId, x: ev.clientX ?? 0, y: ev.clientY ?? 0 })
  }

  function focusPane(paneId) {
    focusedPaneId = paneId
    onOuterFocus?.()
    onGroupFocusChange?.(groupId, paneId)
  }

  function onNestedTabKeyDown(ev, pane, idx, tabId) {
    const len = pane.config.tabs.length
    if (ev.key === 'ArrowRight' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane, (idx + 1) % len, 'keyboard')
      return
    }
    if (ev.key === 'ArrowLeft' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane, (idx - 1 + len) % len, 'keyboard')
      return
    }
    if (ev.key === 'Home' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane, 0, 'keyboard')
      return
    }
    if (ev.key === 'End' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane, len - 1, 'keyboard')
      return
    }
  }

  function activateTab(pane, idx, cause = 'pointer') {
    focusPane(pane.id)
    menuPaneId = null
    if (pane.config.activeTabIndex === idx) return
    hapticTick('detent')
    captureBefore(cause === 'keyboard' ? 'pointer' : cause)
    startNestedTabSlide(pane, pane.config.activeTabIndex, idx)
    pendingReveal.add(pane.id)
    const next = cloneConfig(config)
    const p = findPaneNode(next.root, pane.id)
    if (!p) return
    p.activeTabIndex = idx
    onGroupConfigChange?.(groupId, next)
  }

  function handleAddTab(pane) {
    const newId = onGroupAllocateView?.(groupId, 'tab')
    if (!newId) return
    focusPane(pane.id)
    menuPaneId = null
    pendingReveal.add(pane.id)
    captureBefore('pointer')
    const next = cloneConfig(config)
    const p = findPaneNode(next.root, pane.id)
    if (!p) return
    const fromIdx = p.activeTabIndex
    p.tabs.push(newId)
    p.activeTabIndex = p.tabs.length - 1
    if (p.tabs.length > 1 && p.grouped === false) delete p.grouped
    startNestedTabSlide({ ...pane, config: p }, fromIdx, p.activeTabIndex)
    onGroupConfigChange?.(groupId, next)
  }

  function handleNewGroupTab(pane) {
    menuPaneId = null
    focusPane(pane.id)
    const direction = pane.h > pane.w ? 'vertical' : 'horizontal'
    onNewGroupTab?.(pane.id, groupId, direction)
  }

  function handleCloseTab(pane, tabId) {
    const next = removeViewFromLayout(cloneConfig(config), tabId)
    if (!next.root) {
      onGroupClose?.(groupId)
      return
    }
    captureBefore('pointer')
    ensureTabGroupIds(next.root, config.root)
    onGroupConfigChange?.(groupId, next)
  }

  function togglePaneFullscreenForView(viewId) {
    if (!config?.root || !viewId) return
    menuPaneId = null
    onGroupConfigChange?.(groupId, toggleMaximizedView(config, viewId, 'pane'))
  }

  function handleClosePane(pane) {
    const ids = [...pane.config.tabs]
    const apply = () => {
      captureBefore('pointer')
      let next = cloneConfig(config)
      for (let i = 0; i < ids.length; i++) {
        const res = removeViewFromLayout(next, ids[i])
        if (!res.root) {
          onGroupClose?.(groupId)
          return
        }
        next = res
      }
      ensureTabGroupIds(next.root, config.root)
      onGroupConfigChange?.(groupId, next)
    }
    if (onRequestClosePane) onRequestClosePane(ids, apply)
    else apply()
  }

  function canSplit(pane, side) {
    return canSplitRect(pane, side, {
      gap: HORIZON_METRICS.gap,
      outerPadding: 0,
      minPaneW: HORIZON_METRICS.groupMinW,
      minPaneH: HORIZON_METRICS.groupMinH,
    })
  }

  function handleSplitFromView(viewId, direction) {
    // Match the old per-view H/V triggers: let splitNewPaneInLayout apply the
    // layout's own min-ratio/max-depth rules (the ⋯ menu owns these actions now).
    const newId = onGroupAllocateView?.(groupId, 'split')
    if (!newId) return
    const next = cloneConfig(config)
    const res = splitNewPaneInLayout(next, viewId, direction, newId, { maxDepth: 6 })
    if (!res.newViewId) return
    ensureTabGroupIds(res.config.root, config.root)
    menuPaneId = null
    onGroupConfigChange?.(groupId, res.config)
  }

</script>

<box
  {@attach attachRoot}
  objectName={`group-content-${groupId}`}
  class="relative w-full h-full overflow-hidden">
  <!-- Nested L2 pane cards (one surface notch lighter) -->
  {#each solved.paneList as pane (pane.id)}
    {const nov = $derived(nestedOverflow.get(pane.id))}
    {const nscroll = $derived(nov ? nov.scrollX : 0)}
    {const compactHeader = $derived(pane.w < 360)}
    {const minimalHeader = $derived(pane.w < 250)}
    {const collapseActiveTab = $derived(compactHeader && collapseInactiveTabs)}
    {const paneFocused = $derived(effectiveFocusedPaneId === pane.id)}
    {const well = $derived(chrome.contentRect(pane))}
    {const activeTabId = $derived(pane.config.tabs[pane.config.activeTabIndex])}
    {const paneFs = $derived(paneFullscreenActive(config))}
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
    {const activeIsGroup = $derived(Boolean(activeTabId && groupLayouts[activeTabId]))}
    {const activePill = $derived(pills.get(pane.id))}
    {const activeIsDragging = $derived(isNestedTabDragging(activeTabId))}
    {const tabSlide = $derived(tabSlides.get(pane.id))}
    {const paneSliding = $derived(Boolean(tabSlide && tabSlide.toViewId === activeTabId && pane.config.tabs.indexOf(tabSlide.fromViewId) !== -1))}
    {const faceBorder = $derived(isGlass
      ? isLitRim
        ? paneFocused
          ? `border-[${HL_GLASS.rimFocused}]`
          : `border-[${HL_GLASS.rim}]`
        : paneFocused
          ? `border-[${HL_GLASS.borderHover}]`
          : `border-[${HL_GLASS.borderLayer2}]`
      : isLitRim
        ? paneFocused
          ? `border-[${HL_GLASS.solidRimFocused}]`
          : `border-[${HL_GLASS.solidRim}]`
        : paneFocused
          ? 'border-[var(--hl-frame)]/75'
          : 'border-[var(--hl-frame)]/40')}
    {const rimTopColor = $derived(isGlass
      ? paneFocused
        ? HL_GLASS.rimTopFocused
        : HL_GLASS.rimTop
      : paneFocused
        ? HL_GLASS.solidRimTopFocused
        : HL_GLASS.solidRimTop)}
    {const wellClass = $derived(`absolute rounded border ${wellBorder} ${paneFocused ? `bg-[${nestedLayer3}]` : `bg-[${nestedLayer3Dim}]`} opacity-100`)}
    <box
      objectName={`group-pane-${pane.id}`}
      x={pane.x}
      y={pane.y}
      width={pane.w}
      height={pane.h}
      class="absolute rounded-[10px] overflow-hidden"
      onpointerenter={() => focusPane(pane.id)}
      onpointerdown={() => {
        focusPane(pane.id)
        menuPaneId = null
      }}
      oncontextmenu={(ev) => {
        const activeTab = pane.config.tabs[pane.config.activeTabIndex]
        emitGroupContextMenu(ev, { region: 'pane', paneId: pane.id, tabId: activeTab })
      }}>
      <box
        class={`absolute rounded-[10px] border bg-[${nestedLayer2}] overflow-hidden ${faceBorder}`}
        x={0}
        y={0}
        width={Math.max(0, pane.w)}
        height={Math.max(0, pane.h)}>
        {#if !activeIsGroup}
          <box
            objectName={`group-pane-well-${pane.id}`}
            x={well.x - pane.x - HORIZON_METRICS.borderWidth}
            y={well.y - pane.y - HORIZON_METRICS.borderWidth}
            width={well.w}
            height={well.h}
            class={wellClass} />
        {/if}
        {#if !paneSliding && sideRects.leftRect && sideRects.left}
          <ViewSidebar
            objectName={`group-sidebar-left-${pane.id}`}
            side="left"
            sidebar={sideRects.left}
            progress={sideRects.left.progress ?? 1}
            x={sideRects.leftRect.x - pane.x - HORIZON_METRICS.borderWidth}
            y={sideRects.leftRect.y - pane.y - HORIZON_METRICS.borderWidth}
            width={sideRects.leftRect.w}
            height={sideRects.leftRect.h}
            {material}
            onAction={(actionId) => { if (activeTabId) onSidebarAction?.(activeTabId, 'left', actionId) }} />
        {/if}
        {#if !paneSliding && sideRects.rightRect && sideRects.right}
          <ViewSidebar
            objectName={`group-sidebar-right-${pane.id}`}
            side="right"
            sidebar={sideRects.right}
            progress={sideRects.right.progress ?? 1}
            x={sideRects.rightRect.x - pane.x - HORIZON_METRICS.borderWidth}
            y={sideRects.rightRect.y - pane.y - HORIZON_METRICS.borderWidth}
            width={sideRects.rightRect.w}
            height={sideRects.rightRect.h}
            {material}
            onAction={(actionId) => { if (activeTabId) onSidebarAction?.(activeTabId, 'right', actionId) }} />
        {/if}
        {#if isLitRim}
          <box class={`absolute top-0 left-2 right-2 h-px pointer-events-none bg-[${rimTopColor}]`} />
        {/if}
        {#if tabH > 0.5}
        <box
          objectName={`group-tabbar-${pane.id}`}
          x={HORIZON_METRICS.panePadding}
          y={HORIZON_METRICS.panePadding}
          width={Math.max(0, pane.w - 14)}
          height={tabH}
          class="absolute flex flex-row items-center gap-1 min-w-0"
          oncontextmenu={(ev) => {
            const activeTab = pane.config.tabs[pane.config.activeTabIndex]
            emitGroupContextMenu(ev, { region: 'tabbar', paneId: pane.id, tabId: activeTab })
          }}>
          <box
            {@attach attachViewport(pane.id)}
            objectName={`group-tabviewport-${pane.id}`}
            class={`relative flex flex-row items-center ${tabHClass} min-w-0 shrink overflow-hidden`}>
            {#if activePill}
              <box
                objectName={`group-active-pill-${pane.id}`}
                x={activePill.x}
                y={activePill.y}
                width={activePill.w}
                height={Math.max(0, tabH)}
                class={`absolute z-0 pointer-events-none rounded border ${isGlass ? `border-[${HL_GLASS.borderHover}]` : 'border-[var(--hl-frame)]/65'} transition-opacity duration-${TAB_PILL_OPACITY_MS} ease-out ${isGlass ? `bg-[${nestedTabActive}]` : 'bg-[var(--hl-tab-active-bg)]'} ${activeIsDragging ? `opacity-${Math.round(TAB_PILL_DRAG_OPACITY * 100)}` : 'opacity-100'}`} />
            {/if}
            <box
              {@attach attachStrip(pane.id)}
              objectName={`group-tabs-${pane.id}`}
              role="tablist"
              class={`relative z-1 flex flex-row items-center gap-1 ${tabHClass} shrink-0 ${nscroll > 0.5 ? `translate-x-[-${nscroll.toFixed(2)}px]` : ''}`}>
                {#each pane.config.tabs as tabId, idx (tabId)}
                  {const isActive = $derived(idx === pane.config.activeTabIndex)}
                  {const isCollapsed = $derived(collapseAllTabs || (collapseInactiveTabs && (!isActive || collapseActiveTab)))}
                  {const title = $derived(resolveViewTitle(viewTitles, tabId))}
                  {const longTitle = $derived(title.length > 16)}
                  {const tabRest = $derived(isGlass
                    ? `bg-transparent border-[${HL_GLASS.borderSubtle}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
                    : 'bg-transparent border-[var(--hl-frame)]/35 hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65')}
                  {const favicon = $derived(resolveViewFavicon(viewFavicons, tabId))}
                  {const isDraggingThis = $derived(isNestedTabDragging(tabId))}
                  {const enterEntry = $derived(nestedEntering.get(pane.id + ':' + tabId))}
                  {const isEntering = $derived(Boolean(enterEntry))}
                  {const enterEased = $derived(enterEntry ? (enterEntry.eased ?? 0) : 1)}
                  {const enterScale = $derived(TAB_ENTER_SCALE + (1 - TAB_ENTER_SCALE) * enterEased)}
                  {const enterTx = $derived(-TAB_ENTER_OFFSET_PX + TAB_ENTER_OFFSET_PX * enterEased)}
                  {const flipDx = $derived(tabFlipDx.get(pane.id + ':' + tabId) ?? 0)}
                  {const fadePct = $derived(isEntering ? Math.round(enterEased * 100) : isDraggingThis ? Math.round(TAB_PILL_DRAG_OPACITY * 100) : 100)}
                  {const tabTransform = $derived(isEntering
                    ? `translate-x-[${enterTx.toFixed(2)}px] zoom-[${enterScale.toFixed(3)}]`
                    : flipDx !== 0
                      ? `translate-x-[${flipDx}px]`
                      : `transition duration-${effectiveHoverMs} ease-out`)}
                  {const activeFallback = $derived(isGlass
                    ? `bg-[${nestedTabActive}] border-[${HL_GLASS.borderHover}]`
                    : 'bg-[var(--hl-tab-active-bg)] border-[var(--hl-frame)]/65')}
                  <box
                    {@attach attachTab(pane.id, tabId)}
                    objectName={`group-tab-${tabId}`}
                    role="tab"
                    aria-selected={isActive}
                    tabindex={isActive ? 0 : -1}
                    class={`group relative z-1 flex flex-row items-center ${tabHClass} shrink-0 rounded border cursor-grab overflow-hidden ${isCollapsed ? `justify-center gap-0 px-0 ${tabWClass}` : 'gap-[6px] px-2 max-w-[168px]'} ${isActive ? (activePill ? 'bg-transparent border-transparent' : activeFallback) : tabRest} ${isDraggingThis ? 'border-dashed border-[var(--hl-accent)]' : ''} ${tabTransform} ${isEntering ? '' : 'scale-100'} opacity-${fadePct}`}
                    onpointerdown={(ev) => handleTabPointerDown(ev, pane, idx, tabId)}
                    onkeydown={(ev) => onNestedTabKeyDown(ev, pane, idx, tabId)}
                    onpointermove={onTabDragMove}
                    onpointerup={onTabDragUp}
                    onpointercancel={onTabDragCancel}
                    oncontextmenu={(ev) => emitGroupContextMenu(ev, { region: 'tab', paneId: pane.id, tabId })}>
                    {#if favicon}
                      <image objectName={`group-tab-favicon-${tabId}`} src={favicon} class="w-3 h-3 shrink-0 object-contain" />
                    {:else}
                      <icon name={resolveViewIcon(viewIcons, tabId)} class={`w-3 h-3 shrink-0 text-[${groupLayouts[tabId] ? 'var(--hl-tone-success)' : 'var(--hl-accent)'}]`} />
                    {/if}
                    {#if !isCollapsed}
                      <text
                        class={`text-[11px] font-medium ${longTitle ? 'truncate max-w-[112px]' : ''} ${isActive ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)] group-hover:text-[var(--hl-fg)]'}`}>
                        {title}
                      </text>
                      <button
                        objectName={`group-tab-close-${tabId}`}
                        class={`flex items-center justify-center w-4 h-4 rounded-[3px] shrink-0 ${isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'} hover:bg-[var(--hl-fg)]/14`}
                        onpointerdown={(ev) => ev.stopPropagation?.()}
                        onclick={(ev) => {
                          ev.stopPropagation?.()
                          handleCloseTab(pane, tabId)
                        }}>
                        <icon name="x" class="w-3 h-3 text-[var(--hl-muted)]" />
                      </button>
                    {/if}
                  </box>
                {/each}
              </box>
            <button
              objectName={`group-scroll-left-${pane.id}`}
              aria-label="Scroll nested tabs left"
              class={`group absolute z-2 left-0 top-0 ${tabHClass} w-[10px] flex items-center justify-center transition-opacity duration-150 ${nov && nov.leftCount > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
              onclick={() => { const t = nextStepScrollTarget(nestedOverflow.get(pane.id), -1); if (t != null) animateNestedScroll(pane.id, t) }}>
              <box class={`w-px h-4 rounded-full ${isGlass ? 'bg-[var(--hl-fg)]/35 group-hover:bg-[var(--hl-fg)]/75' : 'bg-[var(--hl-frame)] group-hover:bg-[var(--hl-fg)]/60'}`} />
            </button>
            <button
              objectName={`group-scroll-right-${pane.id}`}
              aria-label="Scroll nested tabs right"
              class={`group absolute z-2 right-0 top-0 ${tabHClass} w-[10px] flex items-center justify-center transition-opacity duration-150 ${nov && nov.rightCount > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
              onclick={() => { const t = nextStepScrollTarget(nestedOverflow.get(pane.id), 1); if (t != null) animateNestedScroll(pane.id, t) }}>
              <box class={`w-px h-4 rounded-full ${isGlass ? 'bg-[var(--hl-fg)]/35 group-hover:bg-[var(--hl-fg)]/75' : 'bg-[var(--hl-frame)] group-hover:bg-[var(--hl-fg)]/60'}`} />
            </button>
          </box>
          {#if !minimalHeader}
            <button
              objectName={`group-add-${pane.id}`}
              class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded shrink-0 bg-transparent ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
              onclick={() => handleAddTab(pane)}>
              <icon name="plus" class="w-3 h-3 text-[var(--hl-muted)]" />
            </button>
          {/if}
          <box class={`flex-1 min-w-0 ${tabHClass}`} />
          <button
            objectName={`group-menu-${pane.id}`}
            aria-expanded={menuPaneId === pane.id}
            class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border shrink-0 ${menuPaneId === pane.id ? menuOpenLook : `border-transparent ${barHover}`}`}
            onclick={() => { menuPaneId = menuPaneId === pane.id ? null : pane.id }}>
            <icon name="more-horizontal" class="w-3 h-3 text-[var(--hl-muted)]" />
          </button>
          {#if !compactHeader}
            <button
              objectName={`group-pin-${pane.id}`}
              aria-label="Pin active tab"
              class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border border-transparent ${barHover} shrink-0`}
              onclick={() => {
                menuPaneId = null
                const activeId = pane.config.tabs[pane.config.activeTabIndex]
                if (activeId) onGroupPinView?.(groupId, pane.id, activeId)
              }}>
              <icon name="pin" class="w-3 h-3 text-[var(--hl-muted)]" />
            </button>
            <button
              objectName={`group-fullscreen-${pane.id}`}
              aria-label={paneFs ? 'Exit pane fullscreen' : 'Pane fullscreen'}
              class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border border-transparent shrink-0 ${barHover}`}
              onclick={() => togglePaneFullscreenForView(activeTabId)}>
              <icon name={paneFs ? 'minimize' : 'maximize'} class="w-3 h-3 text-[var(--hl-muted)]" />
            </button>
            <button
              objectName={`group-close-pane-${pane.id}`}
              aria-label="Close pane"
              class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border border-transparent shrink-0 hover:bg-[var(--hl-tone-danger)]/18 hover:border-[var(--hl-tone-danger)]/55`}
              onclick={() => handleClosePane(pane)}>
              <icon name="x" class="w-3 h-3 text-[var(--hl-muted)]" />
            </button>
          {/if}
        </box>
        {/if}
        {#if viewToolbar || leftSidebar || rightSidebar}
          <ViewToolbar
            objectName={`group-toolbar-${pane.id}`}
            toolbar={viewToolbar}
            {leftSidebar}
            {rightSidebar}
            leftOpen={leftSidebarOpen}
            rightOpen={rightSidebarOpen}
            height={toolbarH}
            progress={toolbarProgress}
            x={HORIZON_METRICS.panePadding}
            y={HORIZON_METRICS.panePadding + tabH + HORIZON_METRICS.headerGap * tabP}
            width={Math.max(0, pane.w - (HORIZON_METRICS.borderWidth + HORIZON_METRICS.panePadding) * 2)}
            {material}
            onAction={(actionId) => { if (activeTabId) onToolbarAction?.(activeTabId, actionId) }}
            onNavigate={(url) => { if (activeTabId) onToolbarNavigate?.(activeTabId, url) }}
            onToggleSidebar={(side) => chrome.toggleSidebar(pane, side)} />
        {/if}
      </box>
    </box>
  {/each}

  <!-- Nested group views (recursive chrome; leaf ViewCards render in the outer stage layer for m:1) -->
  {#each viewEntries as entry (entry.viewId)}
    {const r = $derived(entry.rect)}
    {const slide = $derived(tabSlides.get(entry.pane.id))}
    {const isOutgoingView = $derived(Boolean(slide && slide.fromViewId === entry.viewId && slide.toViewId !== entry.viewId))}
    {#if groupLayouts[entry.viewId]}
      <box
        objectName={`group-view-${entry.viewId}`}
        x={r.x + (isOutgoingView ? slide.outgoingPx : 0)}
        y={r.y}
        width={r.w}
        height={r.h}
        class={`absolute rounded overflow-hidden ${entry.isActive || isOutgoingView ? '' : 'hidden'} ${isOutgoingView ? 'z-10' : ''}`}>
        <box class="absolute" x={0} y={0} width={r.w} height={r.h}>
          <GroupContentRecursive
            groupId={entry.viewId}
            config={groupLayouts[entry.viewId]}
            width={r.w}
            height={r.h}
            {material}
            {motion}
            {motionOptions}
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
            {sidebarOpenState}
            {onSidebarOpenStateChange}
            {onSidebarPresenceChange}
            {collapseInactiveTabs}
            {collapseAllTabs}
            {groupLayouts}
            {groupFocusMap}
            {onGroupFocusChange}
            {viewTitles}
            {viewIcons}
            {viewFavicons}
            {onGroupConfigChange}
            {onGroupAllocateView}
            {onGroupClose}
            {onGroupPinView}
            {onNewGroupTab}
            {onOuterFocus}
            {nodeRegistry}
            {onGroupTabDragStart}
            {onTabDragMove}
            {onTabDragUp}
            {onTabDragCancel}
            {onContextMenu}
            {activeDragTabIds}
            {clock}
            {onNestedSlides} />
        </box>
      </box>
    {/if}
  {/each}

  <!-- Nested resizers -->
  {#each solved.resizers as rz (rz.id)}
    {const isActive = $derived(resizer.activeResizerId === rz.id)}
    {const isHoriz = $derived(rz.direction === 'horizontal')}
    <box
      objectName={`group-resizer-${rz.id}`}
      role="separator"
      tabindex={0}
      aria-orientation={rz.direction}
      aria-label={`Resize nested split ${rz.id}`}
      x={rz.x}
      y={rz.y}
      width={rz.w}
      height={rz.h}
      class={`group absolute flex items-center justify-center bg-transparent ${isHoriz ? 'cursor-col-resize' : 'cursor-row-resize'}`}
      onpointerdown={(ev) => resizer.onResizerDown(ev, rz)}
      onpointermove={(ev) => resizer.onResizerMove(ev, rz)}
      onpointerup={resizer.onResizerUp}
      onpointercancel={resizer.onResizerUp}
      ondblclick={() => resizer.onResizerDoubleClick(rz)}
      onkeydown={(ev) => resizer.onResizerKeyDown(ev, rz)}>
      <box
        width={isHoriz ? 2 : Math.max(24, rz.w - 16)}
        height={isHoriz ? Math.max(24, rz.h - 16) : 2}
        class={`rounded-full pointer-events-none ${isHoriz ? 'bg-gradient-to-b' : 'bg-gradient-to-r'} from-transparent via-[var(--hl-accent)] to-transparent ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
    </box>
  {/each}

  <!-- Nested junctions: both axes resize where 3+ nested panes meet -->
  {#each junctions as j (j.id)}
    {const isActive = $derived(resizer.activeJunctionId === j.id)}
    <box
      objectName={`group-junction-${j.id}`}
      role="separator"
      tabindex={0}
      aria-label={`Resize ${j.paneCount} pane nested junction`}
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
      <box class={`w-1.5 h-1.5 rounded-full bg-[var(--hl-accent)] ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
    </box>
  {/each}

  <!-- Closing tab clones (group-root overlay survives nested pane removal) -->
  {#each tabExitClones as c (c.key)}
    {const ce = $derived(c.eased ?? 0)}
    <box
      objectName={`group-exit-clone-${c.tabId}`}
      x={c.rootX}
      y={c.rootY}
      width={c.w}
      height={c.h}
      class={`absolute z-[4] pointer-events-none flex flex-row items-center px-2 rounded border ${isGlass ? (c.wasActive ? `bg-[${nestedTabActive}] ${wellBorder}` : `bg-[${HL_GLASS.layer3muted}] border-[${HL_GLASS.borderSubtle}]`) : (c.wasActive ? `bg-[var(--hl-tab-active-bg)] ${wellBorder}` : 'bg-[var(--hl-layer3muted)] border-[var(--hl-frame)]/35')} opacity-${Math.round((1 - ce) * 100)} zoom-[${(1 - TAB_CLOSE_SCALE_DELTA * ce).toFixed(3)}]`}>
      <text class={`text-[11px] font-medium ${c.wasActive ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)]'}`}>{c.title}</text>
    </box>
  {/each}

  <!-- Nested pane actions menu -->
  {#if menuPane}
    {const mp = $derived(menuPane)}
    {const menuActiveId = $derived(mp ? mp.config.tabs[mp.config.activeTabIndex] : null)}
    {const canH = $derived(mp ? canSplit(mp, 'right') : false)}
    {const canV = $derived(mp ? canSplit(mp, 'bottom') : false)}
    {const paneFullscreen = $derived(paneFullscreenActive(config))}
    {const menuRows = $derived(6 + (onNewGroupTab ? 1 : 0))}
    {const menuH = $derived(menuRows * 28 + 9 + 10)}
    {const menuX = $derived(mp
      ? Math.max(4, Math.min(mp.x + mp.w - 7 - PANE_MENU_WIDTH, width - PANE_MENU_WIDTH - 4))
      : 0)}
    {const menuTabH = $derived(mp ? chrome.tabbarHeight(mp) : 0)}
    {const menuY = $derived(mp
      ? Math.max(4, Math.min(mp.y + menuTabH + 11, height - menuH - 4))
      : 0)}
    {const rootRect = $derived(rootNode ? getRect(rootNode) : { x: 0, y: 0 })}
    <portal>
      <box
        objectName="group-pane-menu"
        x={rootRect.x + menuX}
        y={rootRect.y + menuY}
        width={PANE_MENU_WIDTH}
        class={`absolute z-[9000] flex flex-col p-1 rounded-lg border overflow-hidden ${isGlass ? `border-[${HL_GLASS.borderHover}] bg-[var(--hl-popover)]/82` : 'border-[var(--hl-frame)]/65 bg-[var(--hl-popover)]'}`}>
      <!-- H / V split actions moved here from the view cards. -->
      <button
        objectName="group-menu-split-right"
        class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
        onclick={() => { const vid = menuActiveId; menuPaneId = null; handleSplitFromView(vid, 'right') }}>
        <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">Split H</text>
        <text class={`text-[10px] font-mono shrink-0 whitespace-nowrap ${canH ? 'text-[var(--hl-muted)]' : 'text-[var(--hl-tone-danger)]'}`}>{canH ? 'right' : 'min'}</text>
      </button>
      <button
        objectName="group-menu-split-down"
        class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
        onclick={() => { const vid = menuActiveId; menuPaneId = null; handleSplitFromView(vid, 'down') }}>
        <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">Split V</text>
        <text class={`text-[10px] font-mono shrink-0 whitespace-nowrap ${canV ? 'text-[var(--hl-muted)]' : 'text-[var(--hl-tone-danger)]'}`}>{canV ? 'down' : 'min'}</text>
      </button>
      {#if mp}
        <button
          objectName="group-menu-new-tab"
          class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const p = mp; menuPaneId = null; handleAddTab(p) }}>
          <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">New Tab</text>
          <text class="text-[10px] font-mono shrink-0 whitespace-nowrap text-[var(--hl-muted)]">+</text>
        </button>
        <button
          objectName="group-menu-pin"
          class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const pid = mp.id; const vid = menuActiveId; menuPaneId = null; if (vid) onGroupPinView?.(groupId, pid, vid) }}>
          <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">Pin Active Tab</text>
        </button>
      {/if}
      <button
        objectName="group-menu-fullscreen"
        class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
        onclick={() => { const vid = menuActiveId; togglePaneFullscreenForView(vid) }}>
        <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">{paneFullscreen ? 'Exit pane fullscreen' : 'Pane fullscreen'}</text>
        <text class="text-[10px] font-mono shrink-0 whitespace-nowrap text-[var(--hl-muted)]">{paneFullscreen ? 'Esc' : '⌥⇧F'}</text>
      </button>
      <box class={`h-px my-1 mx-0.5 ${isGlass ? `bg-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-frame)]/35'}`} />
      {#if onNewGroupTab && mp}
        <button
          objectName="group-menu-new-group"
          class={`flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => handleNewGroupTab(mp)}>
          <text class="text-xs whitespace-nowrap text-[var(--hl-fg)]">New Group Tab</text>
          <text class="text-[10px] font-mono shrink-0 whitespace-nowrap text-[var(--hl-muted)]">nested</text>
        </button>
      {/if}
      <button
        objectName="group-menu-close"
        class="flex flex-row items-center justify-between gap-2 w-full px-2 py-1.5 rounded-[5px] hover:bg-[var(--hl-tone-danger)]/18"
        onclick={() => handleClosePane(mp)}>
        <text class="text-xs whitespace-nowrap text-[var(--hl-tone-danger)]">Close Pane</text>
      </button>
      </box>
    </portal>
  {/if}
</box>
