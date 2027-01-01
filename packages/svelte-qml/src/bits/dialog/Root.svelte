<script>
  import { DialogRoot, dialogContext } from './dialog.svelte.js'

  let {
    /** `alert-dialog` makes it one. */
    name = 'dialog',
    open = $bindable(false),
    onOpenChange = undefined,
    onOpenChangeComplete = undefined,
    children = undefined,
  } = $props()

  const root = new DialogRoot({
    // svelte-ignore state_referenced_locally
    name,
    parent: dialogContext.find(),
    open: () => open,
    setOpen(next) {
      if (open === next) return
      open = next
      onOpenChange?.(next)
    },
    onComplete: (now) => onOpenChangeComplete?.(now),
  })
  dialogContext.set(root)
</script>

{@render children?.()}
