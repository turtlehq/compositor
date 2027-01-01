<script>
  // Unified declarative popup / context menu surface built on @turtle/svelte-qml's
  // core `backdrop-blur-2xl` utility and non-truncating single-line row layout.
  import { cn } from '../cn.js'
  import Switch from '../Switch.svelte'
  import Input from '../Input.svelte'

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
    onSelect = undefined,
    onRefresh = undefined
  } = $props()

  function handleItemClick(item) {
    if (!item || item.disabled || item.separator) return
    if (onSelect) {
      onSelect(item)
    } else {
      item.onSelect?.()
    }
  }

  function stepNumber(item, dir) {
    const step = Number.isFinite(item.step) ? item.step : 1
    let next = Number(item.value ?? 0) + dir * step
    if (item.min !== undefined) next = Math.max(item.min, next)
    if (item.max !== undefined) next = Math.min(item.max, next)
    item.onChange?.(next)
    onRefresh?.()
  }

  function baseObjectName(item) {
    return item.objectName || (item.id ? `context-item-${item.id}` : undefined)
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
      {:else if item.kind === 'switch'}
        <box
          class={cn(
            'relative z-1 flex flex-row items-center justify-between gap-2 w-full h-7 px-2 rounded-[5px] shrink-0',
            item.disabled ? 'opacity-40' : hoverClass
          )}>
          <button
            objectName={baseObjectName(item)}
            disabled={item.disabled}
            class="flex flex-row items-center flex-1 min-w-0 h-full bg-transparent text-left"
            onclick={() => {
              if (item.disabled) return
              if (item.onChange) item.onChange(!item.checked)
              else handleItemClick(item)
              onRefresh?.()
            }}>
            <text class="flex-1 min-w-0 text-xs whitespace-nowrap text-[var(--hl-fg)]">{item.label}</text>
          </button>
          <Switch
            checked={Boolean(item.checked)}
            disabled={item.disabled}
            aria-label={item.label}
            class="shrink-0 scale-75 origin-right"
            onCheckedChange={(v) => {
              if (item.disabled) return
              if (item.onChange) item.onChange(Boolean(v))
              else handleItemClick(item)
              onRefresh?.()
            }} />
        </box>
      {:else if item.kind === 'segmented'}
        <box class="relative z-1 flex flex-col gap-1 w-full h-[52px] px-2 py-1 justify-center shrink-0">
          <text class="text-[10px] font-medium text-[var(--hl-muted)] whitespace-nowrap">{item.label}</text>
          <box class="flex flex-row items-center gap-0.5 p-0.5 rounded-md bg-[var(--hl-layer3muted)]/70">
            {#each item.options || [] as opt (String(opt.value))}
              <button
                objectName={baseObjectName(item) ? `${baseObjectName(item)}-${opt.value}` : undefined}
                aria-pressed={item.value === opt.value ? 'true' : 'false'}
                class={cn(
                  'flex flex-1 min-w-0 items-center justify-center h-6 px-1.5 rounded-[4px] text-[11px] whitespace-nowrap',
                  item.value === opt.value
                    ? 'bg-[var(--hl-layer3hover)] text-[var(--hl-fg)] font-medium'
                    : 'bg-transparent text-[var(--hl-muted)] hover:text-[var(--hl-fg)]'
                )}
                onclick={() => {
                  item.onChange?.(opt.value)
                  onRefresh?.()
                }}>
                <text class="text-[11px] whitespace-nowrap">{opt.label}</text>
              </button>
            {/each}
          </box>
        </box>
      {:else if item.kind === 'number'}
        <box class={cn('relative z-1 flex flex-row items-center justify-between gap-2 w-full h-7 px-2 rounded-[5px] shrink-0', item.disabled ? 'opacity-40' : '')}>
          <text class="flex-1 min-w-0 text-xs whitespace-nowrap text-[var(--hl-fg)]">{item.label}</text>
          <box class="flex flex-row items-center gap-1 shrink-0">
            <button
              aria-label={`Decrease ${item.label}`}
              class={cn('flex items-center justify-center w-5 h-5 rounded border border-[var(--hl-frame)]/45 bg-[var(--hl-layer3muted)] text-[11px] text-[var(--hl-fg)]', hoverClass)}
              onclick={() => stepNumber(item, -1)}>
              <text>-</text>
            </button>
            <text class="min-w-[28px] text-center text-[11px] font-mono text-[var(--hl-fg)]">{String(item.value ?? 0)}</text>
            <button
              aria-label={`Increase ${item.label}`}
              class={cn('flex items-center justify-center w-5 h-5 rounded border border-[var(--hl-frame)]/45 bg-[var(--hl-layer3muted)] text-[11px] text-[var(--hl-fg)]', hoverClass)}
              onclick={() => stepNumber(item, 1)}>
              <text>+</text>
            </button>
          </box>
        </box>
      {:else if item.kind === 'input'}
        <box class="relative z-1 flex flex-col gap-1 w-full h-[52px] px-2 py-1 justify-center shrink-0">
          <text class="text-[10px] font-medium text-[var(--hl-muted)] whitespace-nowrap">{item.label}</text>
          <Input
            objectName={baseObjectName(item)}
            value={String(item.value ?? '')}
            placeholder={item.placeholder || ''}
            aria-label={item.label}
            class="h-6 w-full text-xs"
            oninput={(ev) => {
              item.onChange?.(ev?.target?.value ?? '')
              onRefresh?.()
            }} />
        </box>
      {:else}
        <button
          objectName={baseObjectName(item)}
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
