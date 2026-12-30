<script>
  import { Popup, popupContext } from '../popup/popup.svelte.js'
  import { Menu, menuContext } from '../menu/menu.svelte.js'

  let { open = $bindable(false), onOpenChange = undefined, onOpenChangeComplete = undefined, children = undefined } = $props()

  const popup = new Popup({
    name: 'context-menu',
    open: () => open,
    setOpen: (next) => {
      if (open === next) return
      open = next
      onOpenChange?.(next)
    },
    onComplete: (now) => onOpenChangeComplete?.(now),
  })
  popupContext.set(popup)
  const menu = new Menu({ popup, returnTo: () => menu.before })
  menuContext.set(menu)
</script>

{@render children?.()}
