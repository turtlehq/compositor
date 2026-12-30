<script>
  // A panel that shows what is behind a link, while the pointer rests on it or a key brought
  // the focus to it.
  import { Popup, popupContext } from '../popup/popup.svelte.js'
  import { linkPreviewContext } from './context.js'

  let {
    open = $bindable(false),
    onOpenChange = undefined,
    onOpenChangeComplete = undefined,
    openDelay = 700,
    closeDelay = 300,
    disabled = false,
    children = undefined,
  } = $props()

  const popup = new Popup({
    name: 'link-preview',
    open: () => open,
    setOpen(next) {
      if (open === next) return
      open = next
      onOpenChange?.(next)
    },
    onComplete: (now) => onOpenChangeComplete?.(now),
  })
  popupContext.set(popup)

  let timer = null
  $effect(() => () => clearTimeout(timer))

  linkPreviewContext.set({
    popup,
    /** Opens it soon, or keeps it open. */
    enter() {
      clearTimeout(timer)
      if (!open && !disabled) timer = setTimeout(() => popup.setOpen(true), openDelay)
    },
    /** Closes it soon: the pointer may be on its way to the panel. */
    leave() {
      clearTimeout(timer)
      if (open) timer = setTimeout(() => popup.close(), closeDelay)
    },
    close() {
      clearTimeout(timer)
      popup.close()
    },
  })
</script>

{@render children?.()}
