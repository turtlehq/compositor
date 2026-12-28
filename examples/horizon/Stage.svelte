<script>
  import { getRect, getSize, onMoved, onViewportResize, pointOf, releasePointerCapture, setPointerCapture } from '#platform'
  import {
    applySplitRatio,
    computeLayoutRects,
    ensureTabGroupIds,
    equalizeSplitRatio,
    nudgeSplitRatio,
    PANE_KEYBOARD_NUDGE_STEP,
    pointerToSplitRatio
  } from '../../src/vendor/horizon-core.js'
  import PaneCard from './PaneCard.svelte'
  import { HORIZON_METRICS } from './tokens.js'

  let {
    config = $bindable(),
    paneValues = {},
    onValueChange,
    onSplitPane,
    onClosePane,
    gap = HORIZON_METRICS.gap,
    outerPadding = HORIZON_METRICS.outerPadding,
    minPaneW = HORIZON_METRICS.minPaneW,
    minPaneH = HORIZON_METRICS.minPaneH,
    resizerHitSize = HORIZON_METRICS.resizerHitSize,
    benchMode = false
  } = $props()

  let stageNode = null
  let stageSize = $state({ width: 1024, height: 620 })
  let activeResizerId = $state(null)
  let dragState = null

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
    return () => {
      if (stageNode === node) stageNode = null
      offMoved?.()
      offVp?.()
    }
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

  function bumpConfig() {
    // Re-assign root reference so reactive deriveds recompute after in-place ratio edits.
    config = { ...config }
  }

  function onResizerPointerDown(ev, rz) {
    activeResizerId = rz.id
    const target = ev.currentTarget
    dragState = { rz, target, pointerId: ev.pointerId }
    setPointerCapture(target, ev.pointerId)
  }

  function onResizerPointerMove(ev, rz) {
    if (!dragState || dragState.rz.id !== rz.id || !stageNode) return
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
    if (!dragState) return
    const { target, pointerId } = dragState
    dragState = null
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
  <!-- Flat keyed pane layer: panes stay mounted across root splits, moves, and neighbor closes -->
  {#each solved.paneList as pane (pane.id)}
    {@const viewId = pane.config.tabs[pane.config.activeTabIndex]}
    <box
      objectName={`pane-${pane.id}`}
      class="absolute"
      x={pane.x}
      y={pane.y}
      width={pane.w}
      height={pane.h}>
      <PaneCard
        paneId={pane.id}
        title={pane.id}
        value={paneValues[pane.id] ?? ''}
        onValueChange={(v) => onValueChange?.(pane.id, v)}
        onSplitH={() => onSplitPane?.(viewId, 'right')}
        onSplitV={() => onSplitPane?.(viewId, 'down')}
        onClose={() => onClosePane?.(viewId)}
        canClose={solved.paneList.length > 1} />
    </box>
  {/each}

  <!-- Flat keyed resizer layer -->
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

