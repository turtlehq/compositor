<script>
  // Unified declarative popup / context menu surface built on @turtle/svelte-qml's
  // core `backdrop-blur-2xl` utility and non-truncating single-line row layout.
  import { cn } from '../cn.js'

  let {
    x = 0,
    y = 0,
    width = 232,
    height = undefined,
    title = '',
    titleObjectName = 'context-menu-title',
    items = [],
    portal = true,
    catcher = true,
    catcherObjectName = 'context-menu-catcher',
    objectName = 'context-menu',
    blurName = '',
    glass = true,
    borderClass = 'border-[var(--hl-frame)]/65',
    hoverClass = 'hover:bg-[var(--hl-layer3hover)]',
    separatorClass = 'bg-[var(--hl-frame)]/35',
    zClass = 'z-[9000]',
    onClose = undefined,
    onSelect = undefined
  } = $props()

  function handleItemClick(item) {
    if (!item || item.disabled || item.separator) return
    if (onSelect) {
      onSelect(item)
    } else {
      item.onSelect?.()
    }
  }
</script>

{#snippet menuBody()}
  <box
    {objectName}
    {x}
    {y}
    {width}
    {height}
    class={cn(
      'absolute flex flex-col p-1 rounded-lg border overflow-hidden',
      zClass,
      glass
        ? blurName
          ? 'border-transparent bg-transparent'
          : `${borderClass} bg-[var(--hl-popover)]/82 backdrop-blur-2xl backdrop-saturate-150`
        : `${borderClass} bg-[var(--hl-popover)]`
    )}>
    {#if glass && blurName}
      <box
        objectName={blurName}
        class={cn(
          'absolute inset-0 pointer-events-none rounded-lg border bg-[var(--hl-popover)]/82 backdrop-blur-2xl backdrop-saturate-150',
          borderClass
        )} />
    {/if}
    {#if title}
      <text
        objectName={titleObjectName}
        class="relative z-1 px-2 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">{title}</text>
    {/if}
    {#each items as item, idx (item.objectName || item.id || `sep-${idx}`)}
      {#if item.separator}
        <box class={cn('relative z-1 h-px my-1 mx-0.5 shrink-0', separatorClass)} />
      {:else}
        <button
          objectName={item.objectName || (item.id ? `context-item-${item.id}` : undefined)}
          disabled={item.disabled}
          class={cn(
            'group relative z-1 flex flex-row items-center justify-between gap-2 w-full h-7 px-2 rounded-[5px] shrink-0',
            item.disabled ? 'opacity-40' : item.danger ? 'hover:bg-[var(--hl-tone-danger)]/18' : hoverClass
          )}
          onclick={() => handleItemClick(item)}>
          <box class="flex flex-row items-center gap-2 flex-1 min-w-0">
            {#if item.icon}
              <icon
                name={item.icon}
                class={cn(
                  'w-3 h-3 shrink-0',
                  item.danger
                    ? 'text-[var(--hl-tone-danger)]'
                    : item.icon === 'check'
                      ? 'text-[var(--hl-accent)]'
                      : 'text-[var(--hl-muted)]'
                )} />
            {/if}
            <text
              class={cn(
                'flex-1 min-w-0 text-xs whitespace-nowrap',
                item.danger ? 'text-[var(--hl-tone-danger)]' : item.muted ? 'text-[var(--hl-muted)]' : 'text-[var(--hl-fg)]'
              )}>{item.label}</text>
          </box>
          {#if item.hint}
            <text
              class={cn(
                'shrink-0 text-[10px] font-mono whitespace-nowrap',
                item.hintDanger ? 'text-[var(--hl-tone-danger)]' : 'text-[var(--hl-muted)]'
              )}>{item.hint}</text>
          {:else if item.icon === 'check'}
            <box class="w-3 h-3 shrink-0" />
          {/if}
        </button>
      {/if}
    {/each}
  </box>
{/snippet}

{#if portal}
  <portal>
    {#if catcher && catcherObjectName}
      <box
        objectName={catcherObjectName}
        class="absolute inset-0"
        onpointerdown={() => onClose?.()}
        oncontextmenu={(ev) => {
          ev.preventDefault?.()
          onClose?.()
        }} />
    {/if}
    {@render menuBody()}
  </portal>
{:else}
  {@render menuBody()}
{/if}
