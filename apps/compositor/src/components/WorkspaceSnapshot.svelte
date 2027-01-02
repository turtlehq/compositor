<script>
  // Inert, presentational snapshot of a workspace layout used for the outgoing
  // slide layer. It renders pane cards and tab labels only — no Stage, no
  // interactive controls, no objectNames, no accessibility roles.
  import { getSize, onMoved } from '#platform'
  import { computeLayoutRects, ensureTabGroupIds, isPaneGrouped } from '@turtle.tech/compositor'
  import { HL, HL_GLASS, HORIZON_METRICS } from '../theme/palette.js'

  let { config = null, viewTitles = {}, material = 'glass', rim = 'lit', hideTabBar = false } = $props()

  let node = null
  let size = $state({ width: 1024, height: 620 })
  const isGlass = $derived(material === 'glass')
  const isLitRim = $derived(rim === 'lit')

  function measure() {
    if (!node) return
    const sz = getSize(node)
    if (sz.width > 0 && sz.height > 0 && (sz.width !== size.width || sz.height !== size.height)) {
      size = { width: sz.width, height: sz.height }
    }
  }

  function attach(n) {
    node = n
    measure()
    const off = onMoved(n, measure)
    return () => {
      off?.()
      if (node === n) node = null
    }
  }

  const solved = $derived.by(() => {
    if (config?.root) ensureTabGroupIds(config.root)
    return computeLayoutRects(
      config?.root,
      { width: Math.max(0, size.width), height: Math.max(0, size.height) },
      {
        gap: HORIZON_METRICS.gap,
        outerPadding: 0,
        minPaneW: HORIZON_METRICS.minPaneW,
        minPaneH: HORIZON_METRICS.minPaneH,
        resizerHitSize: HORIZON_METRICS.resizerHitSize
      }
    )
  })

  const inset = HORIZON_METRICS.borderWidth + HORIZON_METRICS.panePadding
  function paneShowsBar(pane) {
    return !hideTabBar && isPaneGrouped(pane.config)
  }
</script>

<box {@attach attach} class="relative w-full h-full overflow-hidden pointer-events-none">
  {#each solved.paneList as pane (pane.id)}
    {const activeId = $derived(pane.config.tabs[pane.config.activeTabIndex] ?? pane.config.tabs[0] ?? '')}
    {const showBar = $derived(paneShowsBar(pane))}
    {const flush = $derived(!isPaneGrouped(pane.config))}
    {const paneInset = $derived(flush ? 0 : inset)}
    {const wellTop = $derived(paneInset + (showBar ? HORIZON_METRICS.tabBarHeight + HORIZON_METRICS.headerGap : 0))}
    <box
      class={flush
        ? 'absolute overflow-hidden'
        : `absolute rounded-[10px] border ${isGlass ? `border-[${HL_GLASS.borderLayer2}] bg-[${HL_GLASS.layer2}]` : 'border-[var(--hl-frame)]/40 bg-[var(--hl-layer2)]'}`}
      x={pane.x}
      y={pane.y}
      width={pane.w}
      height={pane.h}>
      {#if isLitRim && !flush}
        <box class={`absolute top-0 left-2 right-2 h-px pointer-events-none bg-[${HL_GLASS.rimTop}]`} />
      {/if}
      {#if showBar}
        <box class="absolute flex flex-row items-center gap-1 px-2" x={paneInset} y={paneInset} width={Math.max(0, pane.w - paneInset * 2)} height={HORIZON_METRICS.tabBarHeight}>
          <text class={`text-[11px] truncate ${isGlass ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-fg)]'}`}>{viewTitles[activeId] ?? activeId}</text>
        </box>
      {/if}
      <box
        class={flush
          ? 'absolute'
          : `absolute rounded-[4px] border ${isGlass ? `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3muted}]` : `border-[var(--hl-frame)]/35 bg-[${HL.layer3muted}]`}`}
        x={paneInset}
        y={wellTop}
        width={Math.max(0, pane.w - paneInset * 2)}
        height={Math.max(0, pane.h - wellTop - paneInset)}>
        <box class="flex flex-col px-2 py-2 gap-1">
          <text class="text-[11px] text-[var(--hl-muted)] truncate">{viewTitles[activeId] ?? ''}</text>
        </box>
      </box>
    </box>
  {/each}
</box>
