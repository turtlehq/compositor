<script>
  import MenuTrigger from '../menu/Trigger.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { menuContext } from '../menu/menu.svelte.js'
  import { menubarContext, menubarMenuContext } from './context.js'

  let { ref = $bindable(null), disabled = false, ...rest } = $props()

  const bar = menubarContext.get()
  const menu = menuContext.get()
  const self = menubarMenuContext.get()
  let focused = $state(false)
  const attach = (node) => bar.roving.item(() => self.value, { disabled: () => disabled })(node)

  let own = $derived(
    mergeProps(
      {
        role: 'menuitem',
        'data-highlighted': flag(focused),
        tabindex: disabled || bar.roving.activeId !== self.value ? -1 : 0,
        onpointerenter: (event) => {
          if (!disabled && bar.value && !menu.popup.open) bar.hover(self.value, event)
        },
        onpointermove: (event) => {
          if (!disabled && bar.holding && bar.value && !menu.popup.open) bar.hover(self.value, event)
        },
        onfocus: () => {
          focused = true
          bar.roving.activeId = self.value
        },
        onblur: () => (focused = false),
        onkeydown: (event) => {
          if (!event.defaultPrevented) bar.roving.handleKeyDown(event)
        },
      },
      rest,
    ),
  )
</script>

<MenuTrigger
  bind:ref
  {menu}
  {disabled}
  {attach}
  toggle={(byKey) => (menu.popup.open ? bar.set('') : bar.open(self.value, byKey))}
  {...own} />
