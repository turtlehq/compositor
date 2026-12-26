<script>
  import { scrollIntoView } from '#platform'
  import { CommandState } from './states.svelte.ts'

  let { items = [], placeholder = 'Type a command…', onSelect = undefined, class: className = '' } = $props()

  const cmd = new CommandState()
  const itemNodes = new Map()
  let pointerIndex = $state(-1)

  $effect(() => {
    cmd.items = items
  })

  function selectItem(item) {
    if (!item || item.disabled) return
    onSelect?.(item)
  }

  function handleKeyDown(ev) {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault()
      cmd.move(1)
      const el = cmd.selectedItem && itemNodes.get(cmd.selectedItem.id)
      if (el) scrollIntoView(el)
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault()
      cmd.move(-1)
      const el = cmd.selectedItem && itemNodes.get(cmd.selectedItem.id)
      if (el) scrollIntoView(el)
    } else if (ev.key === 'Enter') {
      ev.preventDefault()
      selectItem(cmd.selectedItem)
    }
  }

  function bindItem(id) {
    return (node) => {
      itemNodes.set(id, node)
      return () => itemNodes.delete(id)
    }
  }
</script>

<box class={['flex flex-col rounded-xl bg-popover border border-border overflow-hidden', className]}>
  <box class="flex items-center gap-2 px-2.5 border-b border-border">
    <icon name="search" class="size-3.5 text-muted-foreground" />
    <input
      role="combobox"
      aria-label={placeholder}
      class="flex-1 h-8 bg-transparent text-popover-foreground placeholder-muted-foreground text-xs"
      value={cmd.query}
      {placeholder}
      oninput={(e) => cmd.setQuery(e.target.value)}
      onkeydown={handleKeyDown} />
  </box>

  <scroll class="flex flex-col h-28 p-1 gap-0.5" role="listbox">
    {#if cmd.filtered.length === 0}
      <box class="flex items-center justify-center h-20">
        <text class="text-muted-foreground text-xs">No matches</text>
      </box>
    {:else}
      {#each cmd.filtered as item, idx (item.id)}
        <button
          {@attach bindItem(item.id)}
          role="option"
          aria-selected={idx === cmd.selectedIndex}
          data-selected={idx === cmd.selectedIndex ? '' : undefined}
          data-highlighted={pointerIndex === idx ? '' : undefined}
          data-disabled={item.disabled ? '' : undefined}
          disabled={Boolean(item.disabled)}
          class="shrink-0 flex items-center justify-between px-2.5 py-1.5 rounded-md transition-colors duration-100 data-[selected]:bg-primary/20 data-[highlighted]:bg-accent disabled:opacity-40"
          onpointerenter={() => {
            pointerIndex = idx
          }}
          onpointerleave={() => {
            if (pointerIndex === idx) pointerIndex = -1
          }}
          onclick={() => {
            cmd.selectedIndex = idx
            selectItem(item)
          }}>
          <box class="flex items-center gap-2">
            {#if item.icon}
              <icon
                name={item.icon}
                class={['size-3.5', idx === cmd.selectedIndex ? 'text-popover-foreground' : 'text-muted-foreground']} />
            {/if}
            <text class={['text-xs text-popover-foreground', idx === cmd.selectedIndex && 'font-medium']}>
              {item.label}
            </text>
          </box>
          {#if item.shortcut}
            <text class={['text-xs font-mono', idx === cmd.selectedIndex ? 'text-popover-foreground' : 'text-muted-foreground']}>{item.shortcut}</text>
          {/if}
        </button>
      {/each}
    {/if}
  </scroll>
</box>
