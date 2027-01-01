<script>
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { collapsibleContext } from './context.js'

  let {
    ref = $bindable(null),
    open = $bindable(false),
    onOpenChange = undefined,
    /** Right after it is drawn or gone, as sizes don't animate. */
    onOpenChangeComplete = undefined,
    disabled = false,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  collapsibleContext.set({
    contentId: uniqueId('collapsible'),
    get open() { return open },
    get disabled() { return disabled },
    toggle() {
      open = !open
      onOpenChange?.(open)
    },
  })

  // svelte-ignore state_referenced_locally
  let was = open
  $effect(() => {
    if (open === was) return
    was = open
    onOpenChangeComplete?.(open)
  })

  let own = $derived({ 'data-state': open ? 'open' : 'closed', 'data-disabled': flag(disabled), 'data-collapsible-root': '', ...rest })
</script>

<Part bind:ref props={own} told={{ open }} {child} {children} />
