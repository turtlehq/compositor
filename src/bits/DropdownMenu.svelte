<script>
  import { registerDismissableLayer } from './behaviors/dismissable.svelte.js'
  import { bindFloatingPosition } from './behaviors/floating.svelte.js'
  import { RovingFocus } from './behaviors/roving-focus.svelte.js'

  let {
    open = $bindable(false),
    anchor = null,
    items = [],
    side = 'bottom',
    align = 'start',
    sideOffset = 6,
    onSelect = undefined,
    onOpenChange = undefined,
    class: className = '',
  } = $props()

  let contentEl = null
  let pos = $state({ x: 16, y: 16, side: 'bottom', align: 'start' })

  const roving = new RovingFocus({ orientation: 'vertical' })

  function setOpen(next) {
    if (open === next) return
    open = next
    onOpenChange?.(next)
  }

  function select(item) {
    if (!item || item.disabled || item.separator) return
    onSelect?.(item)
    setOpen(false)
  }

  function attachMenu(node) {
    contentEl = node
    const offFloat = bindFloatingPosition(
      () => anchor,
      () => contentEl,
      () => ({ side, align, sideOffset }),
      (next) => {
        pos = next
      },
    )

    const unsubDismiss = registerDismissableLayer({
      getContent: () => contentEl,
      getTrigger: () => (anchor && 'item' in anchor ? anchor : null),
      onDismiss: () => setOpen(false),
    })

    return () => {
      offFloat()
      unsubDismiss()
      if (contentEl === node) contentEl = null
    }
  }

  function attachItem(item) {
    return (node) =>
      roving.register(item.id, () => node, {
        disabled: () => Boolean(item.disabled),
        label: () => item.label,
      })
  }
</script>

{#if open}
  <portal>
    <box
      {@attach attachMenu}
      role="menu"
      data-state="open"
      data-side={pos.side}
      data-align={pos.align}
      x={pos.x}
      y={pos.y}
      class={[
        'absolute flex flex-col w-44 max-h-72 overflow-y-auto p-1 rounded-xl bg-zinc-900 border border-zinc-700 shadow-2xl gap-0.5',
        className,
      ]}>
      {#each items as item (item.id)}
        {#if item.separator}
          <divider class="my-1" />
        {:else}
          <button
            {@attach attachItem(item)}
            role="menuitem"
            data-highlighted={roving.activeId === item.id ? '' : undefined}
            data-disabled={item.disabled ? '' : undefined}
            tabindex={roving.activeId === item.id ? 0 : -1}
            disabled={Boolean(item.disabled)}
            class="flex items-center justify-between px-2.5 py-1.5 rounded-md transition-colors duration-100 data-[highlighted]:bg-zinc-800 hover:bg-zinc-800 disabled:opacity-40"
            onpointerenter={() => {
              if (!item.disabled) roving.activeId = item.id
            }}
            onclick={() => select(item)}
            onkeydown={(ev) => {
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault()
                select(item)
              } else {
                roving.handleKeyDown(ev)
              }
            }}>
            <box class="flex items-center gap-2">
              {#if item.icon}
                <icon name={item.icon} class="size-3.5 text-zinc-400" />
              {/if}
              <text class={['text-xs', item.danger ? 'text-red-400' : 'text-zinc-200']}>{item.label}</text>
            </box>
            {#if item.shortcut}
              <text class="text-zinc-500 text-xs font-mono">{item.shortcut}</text>
            {/if}
          </button>
        {/if}
      {/each}
    </box>
  </portal>
{/if}
