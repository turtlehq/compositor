<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { paginationContext } from './context.js'

  let { ref = $bindable(null), page, disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const root = paginationContext.get()
  let value = $derived(page?.value)
  let selected = $derived(value === root.page)
  let id = $derived(`page-${value}`)
  const attach = root.roving.item(() => id, { disabled: () => disabled })

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        'data-value': value,
        'data-selected': flag(selected),
        'data-pagination-page': '',
        'aria-current': selected ? 'page' : undefined,
        'aria-label': `Page ${value}`,
        disabled,
        onfocus: () => {
          root.roving.activeId = id
        },
        onclick: () => {
          if (!disabled) root.setPage(value)
        },
        onkeydown: (event) => root.roving.handleKeyDown(event),
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} {child} {children} />
