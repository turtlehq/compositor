<script>
  import { Popup, popupContext } from '../popup/popup.svelte.js'
  import { PopoverRoot, popoverContext } from './popover.svelte.js'

  let { open = $bindable(false), onOpenChange = undefined, onOpenChangeComplete = undefined, children = undefined } = $props()

  const popup = new Popup({
    name: 'popover',
    open: () => open,
    setOpen(next) {
      if (open === next) return
      open = next
      onOpenChange?.(next)
    },
    onComplete: (now) => onOpenChangeComplete?.(now),
  })
  const root = new PopoverRoot(popup)
  popupContext.set(popup)
  popoverContext.set(root)

  $effect(() => {
    if (!open) root.byHover = false
  })
  $effect(() => () => root.stay())
</script>

{@render children?.()}
