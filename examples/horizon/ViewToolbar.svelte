<script>
  // App-owned strip directly under a pane's tab strip (ADR 0048, 2026-12-30 ruling).
  // The app supplies the descriptor; Stage/GroupContent only reserve the slot and height.
  import { HL_GLASS } from './tokens.js'

  let {
    objectName = '',
    x = 0,
    y = 0,
    width = 0,
    height = 28,
    toolbar = null,
    material = 'glass',
    onAction,
  } = $props()

  const isGlass = $derived(material === 'glass')
</script>

{#if toolbar && height > 0}
  <box
    {objectName}
    role="toolbar"
    aria-label={toolbar.label ?? 'View toolbar'}
    x={x}
    y={y}
    width={Math.max(0, width)}
    height={height}
    class={`absolute flex flex-row items-center gap-1 px-1.5 rounded border overflow-hidden ${isGlass ? `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3Dim}]` : 'border-[var(--hl-frame)]/35 bg-[var(--hl-well-dim)]'}`}>
    {#each toolbar.controls ?? [] as ctrl (ctrl.id)}
      <button
        objectName={`${objectName}-control-${ctrl.id}`}
        aria-label={ctrl.label ?? ctrl.id}
        class={`flex items-center justify-center w-6 h-6 shrink-0 rounded border border-transparent ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]` : 'hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}`}
        onclick={() => onAction?.(ctrl.id)}>
        <icon name={ctrl.icon ?? 'circle'} class="w-3 h-3 text-[var(--hl-muted)]" />
      </button>
    {/each}
    {#if toolbar.field}
      <box
        objectName={`${objectName}-field`}
        class={`flex flex-row items-center gap-1.5 flex-1 min-w-0 h-6 px-2 rounded border ${isGlass ? `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer2}]` : 'border-[var(--hl-frame)]/45 bg-[var(--hl-layer2)]'}`}>
        {#if toolbar.field.icon}
          <icon name={toolbar.field.icon} class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
        {/if}
        <text
          objectName={`${objectName}-text`}
          class="text-[11px] leading-[16px] truncate text-[var(--hl-fg)]">{toolbar.field.text}</text>
      </box>
    {:else}
      <box class="flex-1 min-w-0 h-6" />
    {/if}
    {#if toolbar.status}
      <text
        objectName={`${objectName}-status`}
        class="text-[11px] leading-[16px] shrink-0 px-1 text-[var(--hl-muted)]">{toolbar.status}</text>
    {/if}
  </box>
{/if}
