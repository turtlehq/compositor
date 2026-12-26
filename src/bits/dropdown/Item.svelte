<script>
  import { getMenuContext } from './menu-context.svelte.js'

  let {
    id,
    label = '',
    icon = undefined,
    shortcut = undefined,
    danger = false,
    disabled = false,
    class: className = '',
  } = $props()

  const menu = getMenuContext()
  const item = $derived({ id, label, icon, shortcut, danger, disabled })

  function attachItem(node) {
    return menu.attachItem(item)(node)
  }
</script>

<button
  {@attach attachItem}
  role="menuitem"
  data-highlighted={menu.roving.activeId === id ? '' : undefined}
  data-disabled={disabled ? '' : undefined}
  tabindex={menu.roving.activeId === id ? 0 : -1}
  {disabled}
  class={[
    'flex items-center justify-between px-2.5 py-1.5 rounded-md transition-colors duration-100 data-[highlighted]:bg-accent disabled:opacity-40',
    className,
  ]}
  onpointerenter={() => {
    if (!disabled) menu.roving.activeId = id
  }}
  onpointerleave={() => {
    if (menu.roving.activeId === id) menu.roving.activeId = null
  }}
  onclick={() => menu.select(item)}
  onkeydown={(ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault()
      menu.select(item)
    } else {
      menu.roving.handleKeyDown(ev)
    }
  }}>
  <box class="flex items-center gap-2">
    {#if icon}
      <icon name={icon} class="size-3.5 text-muted-foreground" />
    {/if}
    <text class={['text-xs', danger ? 'text-destructive' : menu.roving.activeId === id ? 'text-accent-foreground' : 'text-popover-foreground']}>{label}</text>
  </box>
  {#if shortcut}
    <text class="text-muted-foreground text-xs font-mono">{shortcut}</text>
  {/if}
</button>
