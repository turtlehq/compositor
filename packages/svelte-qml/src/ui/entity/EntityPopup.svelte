<script>
  // Floating entity suggestion popup rendered in <portal> above pane and pin chrome (Qt + Web).
  import { bindFloatingPosition } from '../../bits/behaviors/floating.svelte.js'
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { cn } from '../cn.js'

  let {
    open = false,
    anchorEl = null,
    items = [],
    selectedIndex = 0,
    side = 'bottom',
    align = 'start',
    sideOffset = 6,
    objectName = 'entity-popup',
    ariaLabel = 'Suggestions',
    class: className = '',
    onSelect = undefined,
    onHoverIndex = undefined
  } = $props()

  let panelEl = $state(null)
  let pos = $state({ x: -9999, y: -9999, side: 'bottom', align: 'start' })
  const attachPanelRef = bindRefAttach(
    () => panelEl,
    (v) => (panelEl = v)
  )

  $effect(() => {
    if (!open || !anchorEl || !panelEl || items.length === 0) return
    const stop = bindFloatingPosition(
      () => anchorEl,
      () => panelEl,
      () => ({ side, align, sideOffset, collisionPadding: 8, flip: true, shift: true }),
      (next) => { pos = next }
    )
    return stop
  })
</script>

{#if open && items.length > 0}
  <portal>
    <box
      {@attach attachPanelRef}
      {objectName}
      role="listbox"
      aria-label={ariaLabel}
      x={pos.x}
      y={pos.y}
      class={cn(
        'fixed z-[85] flex flex-col gap-0.5 w-[min(320px,90vw)] max-h-[260px] overflow-y-auto p-1 rounded-lg border border-border bg-popover shadow-2xl',
        className
      )}>
      {#each items as item, i (item.uri)}
        <button
          type="button"
          objectName={`${objectName}-item-${i}`}
          aria-current={i === selectedIndex ? 'true' : undefined}
          class={cn(
            'flex flex-row items-center gap-2 w-full px-2 py-1.5 rounded text-left',
            i === selectedIndex ? 'bg-accent text-accent-foreground' : 'hover:bg-muted text-foreground'
          )}
          onpointerenter={() => onHoverIndex?.(i)}
          onpointerdown={(ev) => {
            // Keep focus inside the host input so blur doesn't tear down the popup before click fires.
            ev?.preventDefault?.()
          }}
          onclick={() => onSelect?.(item)}>
          <icon name={item.icon || 'file'} class="w-3.5 h-3.5 shrink-0 text-muted-foreground"></icon>
          <box class="flex flex-col flex-1 min-w-0">
            <text class="text-[11px] font-medium text-foreground truncate">{item.title || item.id}</text>
            {#if item.subtitle}
              <text class="text-[10px] text-muted-foreground truncate">{item.subtitle}</text>
            {/if}
          </box>
          <text class="text-[9px] font-mono text-muted-foreground shrink-0">{item.scheme || item.kind || ''}</text>
        </button>
      {/each}
    </box>
  </portal>
{/if}
