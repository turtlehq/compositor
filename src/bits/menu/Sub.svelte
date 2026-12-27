<script>
  import { Popup, popupContext } from '../popup/popup.svelte.js'
  import { Menu, menuContext } from './menu.svelte.js'

  let { open = $bindable(false), onOpenChange = undefined, onOpenChangeComplete = undefined, children = undefined } = $props()

  const parent = menuContext.get()
  const popup = new Popup({
    name: parent.name,
    open: () => open,
    setOpen: (next) => {
      if (open === next) return
      open = next
      onOpenChange?.(next)
    },
    onComplete: (now) => onOpenChangeComplete?.(now),
  })
  popupContext.set(popup)
  menuContext.set(new Menu({ popup, parent }))
</script>

{@render children?.()}
