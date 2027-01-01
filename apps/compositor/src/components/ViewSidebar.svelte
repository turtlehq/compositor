<script>
  // App-owned per-view sidebar card rendered beside a pane's content well with a gap.
  // The app supplies the descriptor; Stage/GroupContent own placement and open state.
  import { HL_GLASS } from '../theme/palette.js'

  let {
    objectName = '',
    x = 0,
    y = 0,
    width = 180,
    height = 0,
    progress = 1,
    side = 'left',
    sidebar = null,
    material = 'glass',
    onAction,
  } = $props()

  const isGlass = $derived(material === 'glass')
  const items = $derived(sidebar?.items ?? sidebar?.actions ?? [])
  const shown = $derived(Math.max(0, Math.min(1, Number(progress))))
</script>

{#if sidebar && width > 0 && height > 0}
  <box
    {objectName}
    role="complementary"
    aria-label={sidebar.label ?? 'View sidebar'}
    x={x}
    y={y}
    width={width}
    height={height}
    style:opacity={shown}
    class={`absolute flex flex-col overflow-hidden rounded border ${isGlass ? `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3Dim}]` : 'border-[var(--hl-frame)]/35 bg-[var(--hl-well-dim)]'}`}>
    <box class={`flex flex-row items-center gap-1.5 shrink-0 h-7 px-2 border-b ${isGlass ? `border-[${HL_GLASS.borderSubtle}]` : 'border-[var(--hl-frame)]/25'}`}>
      <icon name={sidebar.icon ?? (side === 'left' ? 'panel-left' : 'panel-right')} class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
      <text objectName={`${objectName}-label`} class="text-[11px] leading-[16px] font-medium truncate text-[var(--hl-fg)]">
        {sidebar.label ?? (side === 'left' ? 'Sidebar' : 'Inspector')}
      </text>
    </box>
    <box class="flex flex-col flex-1 min-h-0 gap-0.5 p-1 overflow-y-auto">
      {#each items as item (item.id)}
        <button
          objectName={`${objectName}-item-${item.id}`}
          aria-label={item.label ?? item.id}
          class={`flex flex-row items-center gap-1.5 shrink-0 h-6 px-1.5 rounded border border-transparent text-left ${item.active ? (isGlass ? `bg-[${HL_GLASS.layer3hover}]` : 'bg-[var(--hl-layer3hover)]') : ''} ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]` : 'hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}`}
          onclick={() => onAction?.(item.id)}>
          {#if item.icon}
            <icon name={item.icon} class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
          {/if}
          <text class={`text-[11px] leading-[16px] truncate ${item.active ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)]'}`}>
            {item.label ?? item.id}
          </text>
        </button>
      {/each}
    </box>
  </box>
{/if}
