<script>
  import Part from '../Part.svelte'
  import { uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { dialogContext } from './dialog.svelte.js'

  let {
    ref = $bindable(null),
    id = uniqueId('dialog-title'),
    /** As in h1 to h6. */
    level = 2,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const root = dialogContext.get()
  $effect(() => {
    const mine = id
    root.titleId = mine
    return () => {
      if (root.titleId === mine) root.titleId = null
    }
  })

  let own = $derived(
    mergeProps(
      {
        id,
        role: 'heading',
        'aria-level': level,
        'data-state': root.state,
        [`data-${root.name}-title`]: '',
      },
      rest,
    ),
  )
</script>

<Part bind:ref props={own} {child} {children} />
