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
  import {
    applySplitRatio,
    collectTabViewIds,
    commitDropHover,
    computeDropHover,
    computeLayoutRects,
    contentRectForPane,
    ensureTabGroupIds,
    equalizeSplitRatio,
    nudgeSplitRatio,
    PANE_KEYBOARD_NUDGE_STEP,
    pointerToSplitRatio
  } from '../../src/vendor/horizon-core.js'
  import ViewCard from './ViewCard.svelte'
  import { HORIZON_METRICS } from './tokens.js'

  const DRAG_THRESHOLD_PX = 4

  let {
    config = $bindable(),
    viewValues = {},
    viewTitles = {},
    onValueChange,
    onSplitPane,
    onAddTab,
    onCloseTab,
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

  // DOM/QML node registries for pure core drop-hover measurement (ADR-0012).
  const tabStripNodes = new Map()
  const tabNodes = new Map()

  let dragState = $state(null)
  let activeDragCapture = null

  function measureStage() {
    if (!stageNode) return
    const sz = getSize(stageNode)
    if (sz.width > 0 && sz.height > 0) {
      if (sz.width !== stageSize.width || sz.height !== stageSize.height) {
        stageSize = { width: sz.width, height: sz.height }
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

  // ── Tabs: activation & keyboard ──
  function activateTab(paneConfig, idx) {
    if (paneConfig.activeTabIndex === idx) return
    paneConfig.activeTabIndex = idx
    bumpConfig()
  }

  function onTabKeyDown(ev, pane, idx, tabId) {
    const len = pane.config.tabs.length
    if (ev.key === 'ArrowRight' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane.config, (idx + 1) % len)
      return
    }
    if (ev.key === 'ArrowLeft' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane.config, (idx - 1 + len) % len)
      return
    }
    if (ev.key === 'Home' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane.config, 0)
      return
    }
    if (ev.key === 'End' && len > 1) {
      ev.preventDefault?.()
      activateTab(pane.config, len - 1)
      return
    }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && viewOwnership.totalTabs > 1) {
      ev.preventDefault?.()
      onCloseTab?.(tabId)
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
  }

  function onTabPointerDown(ev, pane, tabId) {
    if (pane.config.locked || !stageNode) return
    const target = ev.currentTarget
    const pt = pointOf(ev)
    const tabRect = getRect(target)
    const stageRect = getRect(stageNode)
    activateTab(pane.config, pane.config.tabs.indexOf(tabId))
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
  }

  function onTabPointerUp() {
    if (!dragState) return
    const current = dragState
    cancelTabDrag()
    if (!current.active || !current.hover || !config?.root) return
    const res = commitDropHover({
      config,
      source: current.sourceGroup,
      hover: current.hover,
      tabIds: current.tabIds,
      activeTabId: current.activeTabId
    })
    if (res.committed) bumpConfig()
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
    if (res.changed) bumpConfig()
  }

  function onResizerPointerUp(ev) {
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
      max: rz.maxRatio
    })
    if (res.changed) bumpConfig()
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
    if (res.changed) bumpConfig()
  }
</script>

<box
  {@attach attachStage}
  objectName="horizon-stage"
  class="relative flex-1 min-h-0 min-w-0 w-full bg-background overflow-hidden">
  <!-- Layer 1: Flat keyed panes (L2 cards + tab bars) -->
  {#each solved.paneList as pane (pane.id)}
    <box
      objectName={`pane-${pane.id}`}
      class="absolute rounded-md border border-border bg-card overflow-hidden"
      x={pane.x}
      y={pane.y}
      width={pane.w}
      height={pane.h}>
      <box
        objectName={`tabbar-${pane.id}`}
        x={borderWidth + panePadding}
        y={borderWidth + panePadding}
        width={Math.max(0, pane.w - (borderWidth + panePadding) * 2)}
        height={tabBarHeight}
        class="absolute flex flex-row items-center gap-1 min-w-0">
        <box
          {@attach attachTabStrip(pane.id)}
          objectName={`tabs-${pane.id}`}
          role="tablist"
          class="flex flex-row items-center gap-1 min-w-0 overflow-hidden">
          {#each pane.config.tabs as tabId, idx (tabId)}
            {@const isActive = idx === pane.config.activeTabIndex}
            {@const isDraggingThis = Boolean(dragState && dragState.active && dragState.tabIds.indexOf(tabId) !== -1)}
            <box
              {@attach attachTabEl(pane.id, tabId)}
              objectName={`tab-${tabId}`}
              role="tab"
              aria-selected={isActive}
              tabindex={isActive ? 0 : -1}
              class={`flex flex-row items-center gap-1 h-7 px-2 rounded border shrink-0 cursor-pointer ${isActive ? 'bg-accent border-input' : 'bg-transparent border-transparent hover:bg-muted'}${isDraggingThis ? ' opacity-40' : ''}`}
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
                  class="flex items-center justify-center w-4 h-4 rounded hover:bg-border"
                  onpointerdown={(ev) => ev.stopPropagation?.()}
                  onclick={(ev) => {
                    ev.stopPropagation?.()
                    onCloseTab?.(tabId)
                  }}>
                  <text class="text-[11px] text-muted-foreground">×</text>
                </button>
              {/if}
            </box>
          {/each}
        </box>
        <button
          objectName={`tab-add-${pane.id}`}
          class="flex items-center justify-center w-7 h-7 rounded border border-transparent hover:bg-muted hover:border-border shrink-0"
          onclick={() => onAddTab?.(pane.config)}>
          <text class="text-xs text-muted-foreground">+</text>
        </button>
      </box>
    </box>
  {/each}

  <!-- Layer 2: Flat keyed view hosts (survive tab switches, splits, moves, drags, and neighbor closes) -->
  {#each viewOwnership.ids as viewId (viewId)}
    {@const owner = viewOwnership.ownerMap.get(viewId)}
    {@const rect = owner
      ? contentRectForPane(owner.pane, {
          panePadding,
          borderWidth,
          tabBarHeight,
          headerGap
        })
      : { x: 0, y: 0, w: 0, h: 0 }}
    <box
      objectName={`view-${viewId}`}
      x={rect.x}
      y={rect.y}
      width={rect.w}
      height={rect.h}
      class={`absolute${!owner || !owner.isActive ? ' hidden' : ''}`}>
      <ViewCard
        {viewId}
        title={viewTitle(viewId)}
        value={viewValues[viewId] ?? ''}
        onValueChange={(v) => onValueChange?.(viewId, v)}
        onSplitH={() => onSplitPane?.(viewId, 'right')}
        onSplitV={() => onSplitPane?.(viewId, 'down')} />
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

  <!-- Layer 4: Drop ghost + floating drag chip (active pointer tab drag only) -->
  {#if dragState && dragState.active}
    {#if dragState.hover}
      {@const h = dragState.hover}
      <box
        objectName="drop-ghost"
        x={h.ghostRect.x}
        y={h.ghostRect.y}
        width={h.ghostRect.w}
        height={h.ghostRect.h}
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
