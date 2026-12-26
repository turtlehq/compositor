<script>
  import { getDropdownContext } from './context.svelte.js'
  import { registerDismissableLayer } from '../behaviors/dismissable.svelte.js'
  import { bindFloatingPosition } from '../behaviors/floating.svelte.js'
  import { RovingFocus } from '../behaviors/roving-focus.svelte.js'
  import { setMenuContext } from './menu-context.svelte.js'

  let { items = [], onSelect = undefined, children = undefined, class: className = '' } = $props()

  const ctx = getDropdownContext()
  let contentEl = null
  // In Qt only an element that listens catches a click. Otherwise it would reach what is
  // behind the menu.
  const swallow = () => {}
  let pos = $state({ x: 16, y: 16, side: 'bottom', align: 'start' })
  const roving = new RovingFocus({ orientation: 'vertical' })

  function select(item) {
    if (!item || item.disabled || item.separator) return
    onSelect?.(item)
    ctx.setOpen(false)
  }

  function attachMenu(node) {
    contentEl = node
    const offFloat = bindFloatingPosition(
      () => ctx.getAnchor(),
      () => contentEl,
      () => ({ side: ctx.side, align: ctx.align, sideOffset: ctx.sideOffset }),
      (next) => {
        pos = next
      },
    )

    const anchor = ctx.getAnchor()
    const unsubDismiss = registerDismissableLayer({
      getContent: () => contentEl,
      getTrigger: () => (anchor && 'item' in anchor ? anchor : null),
      onDismiss: () => ctx.setOpen(false),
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

  setMenuContext({
    get roving() {
      return roving
    },
    select,
    attachItem,
  })
</script>

<box
  {@attach attachMenu}
  role="menu"
  data-state="open"
  data-side={pos.side}
  data-align={pos.align}
  x={pos.x}
  y={pos.y}
  onclick={swallow}
  class={[
    'absolute z-50 flex flex-col cursor-default w-44 max-h-72 overflow-y-auto p-1 rounded-xl glass bg-popover border border-border shadow-2xl gap-0.5 opacity-100',
    className,
  ]}>
  {#if children}
    {@render children()}
  {:else}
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
          class="flex items-center justify-between px-2.5 py-1.5 rounded-md transition-colors duration-100 data-[highlighted]:bg-accent disabled:opacity-40"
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
              <icon name={item.icon} class="size-3.5 text-muted-foreground" />
            {/if}
            <text class={['text-xs', item.danger ? 'text-destructive' : roving.activeId === item.id ? 'text-accent-foreground' : 'text-popover-foreground']}>{item.label}</text>
          </box>
          {#if item.shortcut}
            <text class="text-muted-foreground text-xs font-mono">{item.shortcut}</text>
          {/if}
        </button>
      {/if}
    {/each}
  {/if}
</box>
