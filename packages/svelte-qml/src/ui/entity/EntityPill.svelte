<script>
  // Inline entity pill chip (ADR-0013 / TRL-15). Zero app coupling, Qt + Web parity.
  import { cn } from '../cn.js'

  let {
    ref = null,
    objectName = '',
    removable = false,
    class: className = '',
    onSelect = undefined,
    onRemove = undefined
  } = $props()

  const label = $derived(
    (ref && typeof ref.title === 'string' && ref.title.trim()) ||
      (ref && ref.id) ||
      (ref && ref.uri) ||
      ''
  )
  const scheme = $derived((ref && typeof ref.scheme === 'string' && ref.scheme) || '')
  const iconName = $derived((ref && typeof ref.icon === 'string' && ref.icon) || 'file')
</script>

{#if ref}
  <box
    {objectName}
    class={cn(
      'inline-flex flex-row items-center gap-1 h-5 px-1.5 rounded border border-border bg-muted text-foreground shrink-0',
      className
    )}>
    {#if onSelect}
      <button
        type="button"
        objectName={objectName ? `${objectName}-btn` : ''}
        aria-label={`Open ${label}`}
        class="flex flex-row items-center gap-1 min-w-0"
        onclick={() => onSelect(ref)}>
        <icon name={iconName} class="w-3 h-3 shrink-0 text-muted-foreground"></icon>
        <text class="text-[10px] font-medium text-foreground truncate">{label}</text>
      </button>
    {:else}
      <icon name={iconName} class="w-3 h-3 shrink-0 text-muted-foreground"></icon>
      <text class="text-[10px] font-medium text-foreground truncate">{label}</text>
    {/if}
    {#if scheme}
      <text class="text-[9px] font-mono text-muted-foreground shrink-0">{scheme}</text>
    {/if}
    {#if removable && onRemove}
      <button
        type="button"
        objectName={objectName ? `${objectName}-remove` : ''}
        aria-label={`Remove ${label}`}
        class="flex items-center justify-center w-3.5 h-3.5 rounded hover:bg-accent"
        onclick={() => onRemove(ref)}>
        <icon name="x" class="w-2.5 h-2.5 text-muted-foreground"></icon>
      </button>
    {/if}
  </box>
{/if}
