<script>
  import { setCollapsibleContext } from './context.svelte.js'
  import { bindRefAttach } from '../bind-ref.js'

  let {
    ref = $bindable(null),
    open = $bindable(false),
    disabled = false,
    onOpenChange = undefined,
    children = undefined,
    ...rest
  } = $props()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  setCollapsibleContext({
    get open() {
      return open
    },
    get dataState() {
      return open ? 'open' : 'closed'
    },
    get disabled() {
      return disabled
    },
    toggleOpen() {
      if (disabled) return
      open = !open
      onOpenChange?.(open)
    },
  })
</script>

<box {@attach attachRef} {...rest} data-state={open ? 'open' : 'closed'} data-disabled={disabled ? '' : undefined}>
  {@render children?.()}
</box>
