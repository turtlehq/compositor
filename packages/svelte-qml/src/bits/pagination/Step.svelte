<script>
  // The button for the page before or after.
  import Part from '../Part.svelte'
  import { mergeProps } from '../merge-props.js'
  import { paginationContext } from './context.js'

  let { ref = $bindable(null), by, disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const root = paginationContext.get()
  let id = $derived(by < 0 ? 'prev' : 'next')
  let isDisabled = $derived(Boolean(disabled || !root.canStep(by)))
  const attach = root.roving.item(() => id, { disabled: () => isDisabled })

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        [`data-pagination-${id}`]: '',
        disabled: isDisabled,
        onfocus: () => {
          root.roving.activeId = id
        },
        onclick: () => {
          if (!isDisabled) root.setPage(root.page + by)
        },
        onkeydown: (event) => root.roving.handleKeyDown(event),
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} {child} {children} />
