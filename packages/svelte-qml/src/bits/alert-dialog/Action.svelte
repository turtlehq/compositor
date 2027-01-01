<script>
  // The answer. As in Bits UI it doesn't close the dialog, since what it does may fail.
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { dialogContext } from '../dialog/dialog.svelte.js'

  let { ref = $bindable(null), disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const root = dialogContext.get()
  let own = $derived({
    type: 'button',
    'data-state': root.state,
    'data-disabled': flag(disabled),
    [`data-${root.name}-action`]: '',
    disabled,
    ...rest,
  })
</script>

<Part as="button" bind:ref props={own} {child} {children} />
