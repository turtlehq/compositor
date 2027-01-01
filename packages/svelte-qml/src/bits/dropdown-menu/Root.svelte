<script>
  import { Popup, popupContext } from '../popup/popup.svelte.js'
  import { Menu, menuContext } from '../menu/menu.svelte.js'

  let { open = $bindable(false), onOpenChange = undefined, onOpenChangeComplete = undefined, children = undefined } = $props()

  const popup = new Popup({
    name: 'dropdown-menu',
    open: () => open,
    setOpen: (next) => {
      if (open === next) return
      open = next
      onOpenChange?.(next)
    },
    onComplete: (now) => onOpenChangeComplete?.(now),
  })
  popupContext.set(popup)
  menuContext.set(new Menu({ popup }))
</script>

{@render children?.()}
