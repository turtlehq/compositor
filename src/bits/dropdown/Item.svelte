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
    'flex items-center justify-between px-2.5 py-1.5 rounded-md transition-colors duration-100 data-[highlighted]:bg-zinc-800 disabled:opacity-40',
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
      <icon name={icon} class="size-3.5 text-zinc-400" />
    {/if}
    <text class={['text-xs', danger ? 'text-red-400' : 'text-zinc-200']}>{label}</text>
  </box>
  {#if shortcut}
    <text class="text-zinc-500 text-xs font-mono">{shortcut}</text>
  {/if}
</button>
