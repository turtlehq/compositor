<script>
  import Part from '../Part.svelte'
  import { uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { dialogContext } from './dialog.svelte.js'

  let {
    ref = $bindable(null),
    id = uniqueId('dialog-description'),
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const root = dialogContext.get()
  $effect(() => {
    const mine = id
    root.descriptionId = mine
    return () => {
      if (root.descriptionId === mine) root.descriptionId = null
    }
  })

  let own = $derived(
    mergeProps(
      {
        id,
        'data-state': root.state,
        [`data-${root.name}-description`]: '',
      },
      rest,
    ),
  )
</script>

<Part bind:ref props={own} {child} {children} />
