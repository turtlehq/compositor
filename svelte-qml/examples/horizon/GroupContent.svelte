<script>
  import { getRect, onWheelOver, pointOf, releasePointerCapture, setPointerCapture } from '#platform'
  import {
    applySplitRatio,
    canSplitRect,
    cloneConfig,
    computeLayoutRects,
    equalizeSplitRatio,
    ensureTabGroupIds,
    nudgeSplitRatio,
    PANE_KEYBOARD_NUDGE_STEP,
    pointerToSplitRatio,
    removeViewFromLayout,
    resolveEffectiveMotion,
    splitNewPaneInLayout,
  } from '../../src/vendor/horizon-core.js'
  import { contentRectForPane, easeTab } from '../../src/vendor/formula-motion.js'
  import { onMotionChange, prefersReducedMotion } from '../../src/theme/motion.js'
  import { tick as hapticTick } from '../../src/haptics.js'
  import { classifyWheel, retargetDestination, sampleWheelScroll, wheelDurationMs, wheelShouldHandle } from './scroll-motion.js'
  import { curveByName, groupSlidePlan, sampleGroupSlide } from './group-motion.js'
  import { HL_GLASS, HL_NESTED, HORIZON_METRICS, MOTION } from './palette.js'
  import GroupContentRecursive from './GroupContent.svelte'
  import ViewToolbar from './ViewToolbar.svelte'
  import { toolbarForPane, toolbarHeightForPane } from './toolbars.js'
  import {
    applyJunctionResize,
    computeResizeJunctions,
    equalizeJunction,
    nudgeJunction
  } from './junctions.js'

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
    toolbarHeight = HORIZON_METRICS.toolbarHeight,
    onToolbarAction,
    viewTitles = {},
    viewIcons = {},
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
  } = $props()

  const CONTENT_OPTS = {
    panePadding: HORIZON_METRICS.panePadding,
    borderWidth: HORIZON_METRICS.borderWidth,
    tabBarHeight: HORIZON_METRICS.tabBarHeight,
    headerGap: HORIZON_METRICS.headerGap,
  }

  function contentOptsForPane(pane) {
    return {
      ...CONTENT_OPTS,
      toolbarHeight: toolbarHeightForPane(pane, viewToolbars, toolbarHeight),
      toolbarSide: 'top',
    }
  }

  let rootNode = null
  let focusedPaneId = $state(null)
  let menuPaneId = $state(null)
  let activeResizerId = $state(null)
  let resizeState = null
  let activeJunctionId = $state(null)
  let junctionState = null

  // Nested tab overflow (same ghost counters + gradient mask as the outer strip).
  const TAB_COUNTER_PAD = 42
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
    groupSwitchMs: Number.isFinite(Number(motionOptions?.groupSwitchMs)) ? Number(motionOptions?.groupSwitchMs) : MOTION.groupSwitchMs,
    hoverMs: Number.isFinite(Number(motionOptions?.hoverMs)) ? Number(motionOptions?.hoverMs) : MOTION.hoverMs,
    tabCurve: motionOptions?.tabCurve ?? MOTION.tabCurve
  })
  const effectiveHoverMs = $derived(effectiveMotion === 'full' ? motionCfg.hoverMs : 0)
  let groupSlide = $state(null)
  let groupSlideRaf = 0
  const pendingTimers = new Set()

  const isGlass = $derived(material === 'glass')
  const isLitRim = $derived(rim === 'lit')
  // Active nested tabs and the L3 well beneath them share one hairline border.
  const wellBorder = $derived(isGlass ? `border-[${HL_GLASS.borderSubtle}]` : 'border-[var(--hl-frame)]/35')
  const tabHClass = `h-[${HORIZON_METRICS.tabBarHeight}px]`
  const tabWClass = `w-[${HORIZON_METRICS.tabBarHeight}px]`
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

  const solved = $derived.by(() => {
    if (!config?.root) return { paneList: [], resizers: [] }
    ensureTabGroupIds(config.root)
    return computeLayoutRects(
      config.root,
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
      const rect = contentRectForPane(pane, contentOptsForPane(pane))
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

  function scheduleTimer(fn, ms) {
    const id = setTimeout(() => {
      pendingTimers.delete(id)
      fn()
    }, ms)
    pendingTimers.add(id)
    return id
  }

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

  function attachRoot(node) {
    rootNode = node
    const offMotion = onMotionChange(() => {
      systemReduced = prefersReducedMotion()
    })
    return () => {
      offMotion?.()
      if (rootNode === node) rootNode = null
      if (scrollRaf) {
        cancelAnimationFrame(scrollRaf)
        scrollRaf = 0
      }
      if (groupSlideRaf) {
        cancelAnimationFrame(groupSlideRaf)
        groupSlideRaf = 0
        groupSlide = null
      }
      for (const id of [...pendingTimers]) clearTimeout(id)
      pendingTimers.clear()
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
          cancelAnimationFrame(scrollRaf)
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
    const now = Date.now()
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
      cancelAnimationFrame(scrollRaf)
      scrollRaf = 0
    }
    const dur = wheelDurationMs(to - from)
    const startedAt = Date.now()
    const step = () => {
      if (!rootNode) {
        scrollRaf = 0
        return
      }
      const sample = sampleWheelScroll({ from, to, elapsedMs: Date.now() - startedAt, durationMs: dur })
      setNestedScroll(paneId, sample.x)
      if (!sample.done) scrollRaf = requestAnimationFrame(step)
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

  function maskAlphaColor(a) {
    const h = Math.round(Math.max(0, Math.min(1, a)) * 255)
      .toString(16)
      .padStart(2, '0')
    return `#${h}ffffff`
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

  function measurePaneTabLayout(pane) {
    const vpNode = nestedViewportNodes.get(pane.id)
    if (!vpNode) return null
    const vpRect = getRect(vpNode)
    const viewportW = vpRect.width
    if (viewportW <= 0) return null
    const tabs = []
    let x = 0
    for (let i = 0; i < pane.config.tabs.length; i++) {
      const tid = pane.config.tabs[i]
      const tn = nestedTabNodes.get(pane.id + ':' + tid)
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

  function refreshNestedOverflow(revealIds) {
    if (!config?.root || !rootNode) return
    let next = nestedOverflow
    const seen = new Set()
    const revealAnims = []
    for (let i = 0; i < solved.paneList.length; i++) {
      const pane = solved.paneList[i]
      const m = measurePaneTabLayout(pane)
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
      cancelAnimationFrame(scrollRaf)
      scrollRaf = 0
    }
    const dur = effectiveMotion === 'full' ? 160 : 0
    const startedAt = Date.now()
    const step = () => {
      if (!rootNode) {
        scrollRaf = 0
        return
      }
      const raw = dur > 0 ? Math.min(1, (Date.now() - startedAt) / dur) : 1
      setNestedScroll(paneId, from + (to - from) * easeTab(raw))
      if (raw < 1) scrollRaf = requestAnimationFrame(step)
      else {
        scrollRaf = 0
        setNestedScroll(paneId, to)
      }
    }
    step()
  }

  function scrollTabsStep(pane, dir) {
    const entry = nestedOverflow.get(pane.id)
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
    animateNestedScroll(pane.id, target)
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

  function viewTitle(id) {
    return viewTitles[id] ?? id
  }

  function viewIcon(id) {
    return viewIcons[id] ?? 'file'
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

  function startGroupSlide(pane, fromIdx, toIdx) {
    if (groupSlideRaf) {
      cancelAnimationFrame(groupSlideRaf)
      groupSlideRaf = 0
    }
    groupSlide = null
    if (effectiveMotion !== 'full' || systemReduced) return
    const fromViewId = pane.config.tabs[fromIdx]
    const toViewId = pane.config.tabs[toIdx]
    if (!fromViewId || !toViewId || !groupLayouts[fromViewId] || !groupLayouts[toViewId]) return
    const bodyW = contentRectForPane(pane, contentOptsForPane(pane)).w
    if (bodyW <= 0) return
    const plan = groupSlidePlan({ fromIndex: fromIdx, toIndex: toIdx, bodyWidth: bodyW })
    const durationMs = motionCfg.groupSwitchMs
    const curve = curveByName(motionCfg.tabCurve)
    const startedAt = Date.now()
    groupSlide = { paneId: pane.id, fromViewId, toViewId, outgoingX: 0, plan }
    const step = () => {
      if (!groupSlide || groupSlide.paneId !== pane.id) {
        groupSlideRaf = 0
        return
      }
      const sample = sampleGroupSlide(plan, Date.now() - startedAt, durationMs, curve)
      groupSlide = { ...groupSlide, outgoingX: sample.outgoingX }
      if (!sample.done) groupSlideRaf = requestAnimationFrame(step)
      else {
        groupSlideRaf = 0
        groupSlide = null
      }
    }
    groupSlideRaf = requestAnimationFrame(step)
  }

  function onNestedTabKeyDown(ev, pane, idx, tabId) {
    const len = pane.config.tabs.length
    if (ev.key === 'ArrowRight' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane, (idx + 1) % len)
      return
    }
    if (ev.key === 'ArrowLeft' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane, (idx - 1 + len) % len)
      return
    }
    if (ev.key === 'Home' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane, 0)
      return
    }
    if (ev.key === 'End' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane, len - 1)
      return
    }
  }

  function activateTab(pane, idx) {
    focusPane(pane.id)
    menuPaneId = null
    if (pane.config.activeTabIndex === idx) return
    hapticTick('detent')
    startGroupSlide(pane, pane.config.activeTabIndex, idx)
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
    const next = cloneConfig(config)
    const p = findPaneNode(next.root, pane.id)
    if (!p) return
    p.tabs.push(newId)
    p.activeTabIndex = p.tabs.length - 1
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
    ensureTabGroupIds(next.root, config.root)
    onGroupConfigChange?.(groupId, next)
  }

  function handleClosePane(pane) {
    let next = cloneConfig(config)
    const ids = [...pane.config.tabs]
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

  // ── Nested resizers ──
  function onResizerDown(ev, rz) {
    menuPaneId = null
    activeResizerId = rz.id
    resizeState = { rz, target: ev.currentTarget, pointerId: ev.pointerId }
    setPointerCapture(ev.currentTarget, ev.pointerId)
  }

  function onResizerMove(ev, rz) {
    if (!resizeState || resizeState.rz.id !== rz.id || !rootNode) return
    const pt = pointOf(ev)
    const rr = getRect(rootNode)
    const isHoriz = rz.direction === 'horizontal'
    const pos = isHoriz ? pt.x - rr.x : pt.y - rr.y
    const nextRatio = pointerToSplitRatio(rz, pos, HORIZON_METRICS.gap)
    const res = applySplitRatio(rz.split, rz.index, nextRatio, {
      min: rz.minRatio,
      max: rz.maxRatio,
    })
    if (res.changed) onGroupConfigChange?.(groupId, { ...config })
  }

  function onResizerUp() {
    if (!resizeState) return
    const { target, pointerId } = resizeState
    resizeState = null
    activeResizerId = null
    releasePointerCapture(target, pointerId)
  }

  function onResizerDoubleClick(rz) {
    const nextRatio = equalizeSplitRatio(rz)
    const res = applySplitRatio(rz.split, rz.index, nextRatio, {
      min: rz.minRatio,
      max: rz.maxRatio,
    })
    if (res.changed) onGroupConfigChange?.(groupId, { ...config })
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
    if (res.changed) onGroupConfigChange?.(groupId, { ...config })
  }

  // ── Nested junctions: both split points move together ──
  function onJunctionDown(ev, j) {
    menuPaneId = null
    activeJunctionId = j.id
    const target = ev.currentTarget
    junctionState = { j, target, pointerId: ev.pointerId }
    setPointerCapture(target, ev.pointerId)
  }

  function onJunctionMove(ev, j) {
    if (!junctionState || junctionState.j.id !== j.id || !rootNode) return
    const rr = getRect(rootNode)
    const pt = pointOf(ev)
    if (applyJunctionResize(j, pt.x - rr.x, pt.y - rr.y, HORIZON_METRICS.gap)) {
      onGroupConfigChange?.(groupId, { ...config })
    }
  }

  function onJunctionUp() {
    if (!junctionState) return
    const { target, pointerId } = junctionState
    junctionState = null
    activeJunctionId = null
    releasePointerCapture(target, pointerId)
  }

  function onJunctionDoubleClick(j) {
    if (equalizeJunction(j)) onGroupConfigChange?.(groupId, { ...config })
  }

  function onJunctionKeyDown(ev, j) {
    if (!nudgeJunction(j, ev.key, Boolean(ev.shiftKey), PANE_KEYBOARD_NUDGE_STEP)) return
    ev.preventDefault?.()
    onGroupConfigChange?.(groupId, { ...config })
  }
</script>

<box
  {@attach attachRoot}
  objectName={`group-content-${groupId}`}
  class="relative w-full h-full overflow-hidden">
  <!-- Nested L2 pane cards (one surface notch lighter) -->
  {#each solved.paneList as pane (pane.id)}
    {@const nov = nestedOverflow.get(pane.id)}
    {@const nscroll = nov ? nov.scrollX : 0}
    {@const compactHeader = pane.w < 360}
    {@const minimalHeader = pane.w < 250}
    {@const collapseActiveTab = compactHeader && collapseInactiveTabs}
    {@const paneFocused = effectiveFocusedPaneId === pane.id}
    {@const well = contentRectForPane(pane, contentOptsForPane(pane))}
    {@const activeTabId = pane.config.tabs[pane.config.activeTabIndex]}
    {@const viewToolbar = toolbarForPane(pane, viewToolbars)}
    {@const activeIsGroup = Boolean(activeTabId && groupLayouts[activeTabId])}
    {@const faceBorder = isGlass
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
          : 'border-[var(--hl-frame)]/40'}
    {@const rimTopColor = isGlass
      ? paneFocused
        ? HL_GLASS.rimTopFocused
        : HL_GLASS.rimTop
      : paneFocused
        ? HL_GLASS.solidRimTopFocused
        : HL_GLASS.solidRimTop}
    {@const wellClass = `absolute rounded border ${wellBorder} ${paneFocused ? `bg-[${nestedLayer3}]` : `bg-[${nestedLayer3Dim}]`}`}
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
            x={well.x - pane.x}
            y={well.y - pane.y}
            width={well.w}
            height={well.h}
            class={wellClass} />
        {/if}
        {#if isLitRim}
          <box class={`absolute top-0 left-2 right-2 h-px pointer-events-none bg-[${rimTopColor}]`} />
        {/if}
        <box
          objectName={`group-tabbar-${pane.id}`}
          x={HORIZON_METRICS.panePadding}
          y={HORIZON_METRICS.panePadding}
          width={Math.max(0, pane.w - 14)}
          height={HORIZON_METRICS.tabBarHeight}
          class="absolute flex flex-row items-center gap-1 min-w-0"
          oncontextmenu={(ev) => {
            const activeTab = pane.config.tabs[pane.config.activeTabIndex]
            emitGroupContextMenu(ev, { region: 'tabbar', paneId: pane.id, tabId: activeTab })
          }}>
          <box
            {@attach attachViewport(pane.id)}
            objectName={`group-tabviewport-${pane.id}`}
            class={`relative flex flex-row items-center ${tabHClass} min-w-0 shrink overflow-hidden`}>
            <box
              {@attach attachStrip(pane.id)}
              objectName={`group-tabs-${pane.id}`}
              role="tablist"
              class={`relative flex flex-row items-center gap-1 ${tabHClass} shrink-0 ${nscroll > 0.5 ? `translate-x-[-${nscroll.toFixed(2)}px]` : ''}`}>
                {#each pane.config.tabs as tabId, idx (tabId)}
                  {@const isActive = idx === pane.config.activeTabIndex}
                  {@const isCollapsed = collapseAllTabs || (collapseInactiveTabs && (!isActive || collapseActiveTab))}
                  {@const title = viewTitle(tabId)}
                  {@const longTitle = title.length > 16}
                  {@const tabRest = isGlass
                    ? `bg-transparent border-[${HL_GLASS.borderSubtle}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
                    : 'bg-transparent border-[var(--hl-frame)]/35 hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}
                  <box
                    {@attach attachTab(pane.id, tabId)}
                    objectName={`group-tab-${tabId}`}
                    role="tab"
                    aria-selected={isActive}
                    tabindex={isActive ? 0 : -1}
                    class={`group relative flex flex-row items-center ${tabHClass} shrink-0 rounded border cursor-grab overflow-hidden transition duration-${effectiveHoverMs} ease-out ${isCollapsed ? `justify-center gap-0 px-0 ${tabWClass}` : 'gap-[6px] px-2 max-w-[168px]'} ${isActive ? `${wellBorder} bg-[${nestedTabActive}]` : tabRest}`}
                    onpointerdown={(ev) => handleTabPointerDown(ev, pane, idx, tabId)}
                    onkeydown={(ev) => onNestedTabKeyDown(ev, pane, idx, tabId)}
                    onpointermove={onTabDragMove}
                    onpointerup={onTabDragUp}
                    onpointercancel={onTabDragCancel}
                    oncontextmenu={(ev) => emitGroupContextMenu(ev, { region: 'tab', paneId: pane.id, tabId })}>
                    <icon name={viewIcon(tabId)} class={`w-3 h-3 shrink-0 text-[${groupLayouts[tabId] ? 'var(--hl-tone-success)' : 'var(--hl-accent)'}]`} />
                    {#if !isCollapsed}
                      <text
                        class={`text-xs font-medium ${longTitle ? 'truncate max-w-[112px]' : ''} ${isActive ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)] group-hover:text-[var(--hl-fg)]'}`}>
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
              onclick={() => scrollTabsStep(pane, -1)}>
              <box class={`w-px h-4 rounded-full ${isGlass ? 'bg-[var(--hl-fg)]/35 group-hover:bg-[var(--hl-fg)]/75' : 'bg-[var(--hl-frame)] group-hover:bg-[var(--hl-fg)]/60'}`} />
            </button>
            <button
              objectName={`group-scroll-right-${pane.id}`}
              aria-label="Scroll nested tabs right"
              class={`group absolute z-2 right-0 top-0 ${tabHClass} w-[10px] flex items-center justify-center transition-opacity duration-150 ${nov && nov.rightCount > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
              onclick={() => scrollTabsStep(pane, 1)}>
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
              objectName={`group-close-pane-${pane.id}`}
              aria-label="Close pane"
              class={`flex items-center justify-center ${tabWClass} ${tabHClass} rounded border border-transparent shrink-0 hover:bg-[var(--hl-tone-danger)]/18 hover:border-[var(--hl-tone-danger)]/55`}
              onclick={() => handleClosePane(pane)}>
              <icon name="x" class="w-3 h-3 text-[var(--hl-muted)]" />
            </button>
          {/if}
        </box>
        {#if viewToolbar && toolbarHeight > 0}
          <ViewToolbar
            objectName={`group-toolbar-${pane.id}`}
            toolbar={viewToolbar}
            height={toolbarHeight}
            x={HORIZON_METRICS.panePadding}
            y={HORIZON_METRICS.panePadding + HORIZON_METRICS.tabBarHeight + HORIZON_METRICS.headerGap}
            width={Math.max(0, pane.w - (HORIZON_METRICS.borderWidth + HORIZON_METRICS.panePadding) * 2)}
            {material}
            onAction={(actionId) => { if (activeTabId) onToolbarAction?.(activeTabId, actionId) }} />
        {/if}
      </box>
    </box>
  {/each}

  <!-- Nested group views (recursive chrome; leaf ViewCards render in the outer stage layer for m:1) -->
  {#each viewEntries as entry (entry.viewId)}
    {@const r = entry.rect}
    {@const slide = groupSlide}
    {@const isOutgoingView = Boolean(slide && slide.paneId === entry.pane.id && slide.fromViewId === entry.viewId && slide.toViewId !== entry.viewId)}
    {#if groupLayouts[entry.viewId]}
      <box
        objectName={`group-view-${entry.viewId}`}
        x={r.x + (isOutgoingView ? slide.outgoingX : 0)}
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
            {toolbarHeight}
            {onToolbarAction}
            {collapseInactiveTabs}
            {collapseAllTabs}
            {groupLayouts}
            {groupFocusMap}
            {onGroupFocusChange}
            {viewTitles}
            {viewIcons}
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
            {onContextMenu} />
        </box>
      </box>
    {/if}
  {/each}

  <!-- Nested resizers -->
  {#each solved.resizers as rz (rz.id)}
    {@const isActive = activeResizerId === rz.id}
    {@const isHoriz = rz.direction === 'horizontal'}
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
      onpointerdown={(ev) => onResizerDown(ev, rz)}
      onpointermove={(ev) => onResizerMove(ev, rz)}
      onpointerup={onResizerUp}
      onpointercancel={onResizerUp}
      ondblclick={() => onResizerDoubleClick(rz)}
      onkeydown={(ev) => onResizerKeyDown(ev, rz)}>
      <box class={`rounded-full bg-[var(--hl-accent)] ${isHoriz ? `w-0.5 ${tabHClass}` : `h-0.5 ${tabWClass}`} ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
    </box>
  {/each}

  <!-- Nested junctions: both axes resize where 3+ nested panes meet -->
  {#each junctions as j (j.id)}
    {@const isActive = activeJunctionId === j.id}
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
      onpointerdown={(ev) => onJunctionDown(ev, j)}
      onpointermove={(ev) => onJunctionMove(ev, j)}
      onpointerup={onJunctionUp}
      onpointercancel={onJunctionUp}
      ondblclick={() => onJunctionDoubleClick(j)}
      onkeydown={(ev) => onJunctionKeyDown(ev, j)}>
      <box class={`w-1.5 h-1.5 rounded-full bg-[var(--hl-accent)] ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
    </box>
  {/each}

  <!-- Nested pane actions menu -->
  {#if menuPane}
    {@const mp = menuPane}
    {@const menuActiveId = mp ? mp.config.tabs[mp.config.activeTabIndex] : null}
    {@const canH = mp ? canSplit(mp, 'right') : false}
    {@const canV = mp ? canSplit(mp, 'bottom') : false}
    {@const menuX = mp ? Math.max(4, mp.x + mp.w - 7 - 184) : 0}
    {@const menuY = mp ? Math.min(mp.y + HORIZON_METRICS.tabBarHeight + 11, Math.max(4, height - 128)) : 0}
    {@const rootRect = rootNode ? getRect(rootNode) : { x: 0, y: 0 }}
    <portal>
      <box
        objectName="group-pane-menu"
        x={rootRect.x + menuX}
        y={rootRect.y + menuY}
        width={184}
        class={`flex flex-col p-1 rounded-lg border overflow-hidden ${isGlass ? `border-[${HL_GLASS.borderHover}] bg-[var(--hl-popover)]/82` : 'border-[var(--hl-frame)]/65 bg-[var(--hl-popover)]'}`}>
      <!-- H / V split actions moved here from the view cards. -->
      <button
        objectName="group-menu-split-right"
        class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
        onclick={() => { const vid = menuActiveId; menuPaneId = null; handleSplitFromView(vid, 'right') }}>
        <text class="text-xs text-[var(--hl-fg)]">Split H</text>
        <text class={`text-[10px] font-mono ${canH ? 'text-[var(--hl-muted)]' : 'text-[var(--hl-tone-danger)]'}`}>{canH ? 'right' : 'min'}</text>
      </button>
      <button
        objectName="group-menu-split-down"
        class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
        onclick={() => { const vid = menuActiveId; menuPaneId = null; handleSplitFromView(vid, 'down') }}>
        <text class="text-xs text-[var(--hl-fg)]">Split V</text>
        <text class={`text-[10px] font-mono ${canV ? 'text-[var(--hl-muted)]' : 'text-[var(--hl-tone-danger)]'}`}>{canV ? 'down' : 'min'}</text>
      </button>
      {#if mp}
        <button
          objectName="group-menu-new-tab"
          class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const p = mp; menuPaneId = null; handleAddTab(p) }}>
          <text class="text-xs text-[var(--hl-fg)]">New Tab</text>
          <text class="text-[10px] font-mono text-[var(--hl-muted)]">+</text>
        </button>
        <button
          objectName="group-menu-pin"
          class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => { const pid = mp.id; const vid = menuActiveId; menuPaneId = null; if (vid) onGroupPinView?.(groupId, pid, vid) }}>
          <text class="text-xs text-[var(--hl-fg)]">Pin Active Tab</text>
        </button>
      {/if}
      <box class={`h-px my-1 mx-0.5 ${isGlass ? `bg-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-frame)]/35'}`} />
      {#if onNewGroupTab && mp}
        <button
          objectName="group-menu-new-group"
          class={`flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={() => handleNewGroupTab(mp)}>
          <text class="text-xs text-[var(--hl-fg)]">New Group Tab</text>
          <text class="text-[10px] font-mono text-[var(--hl-muted)]">nested</text>
        </button>
      {/if}
      <button
        objectName="group-menu-close"
        class="flex flex-row items-center justify-between w-full px-2 py-1.5 rounded-[5px] hover:bg-[var(--hl-tone-danger)]/18"
        onclick={() => handleClosePane(mp)}>
        <text class="text-xs text-[var(--hl-tone-danger)]">Close Pane</text>
      </button>
      </box>
    </portal>
  {/if}
</box>
