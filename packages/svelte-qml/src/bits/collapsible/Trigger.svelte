<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { collapsibleContext } from './context.js'

  let { ref = $bindable(null), disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const root = collapsibleContext.get()
  let isDisabled = $derived(Boolean(disabled || root.disabled))

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        'aria-expanded': root.open,
        'aria-controls': root.contentId,
        'data-state': root.open ? 'open' : 'closed',
        'data-disabled': flag(isDisabled),
        'data-collapsible-trigger': '',
        disabled: isDisabled,
        onclick: () => {
          if (!isDisabled) root.toggle()
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} told={{ open: root.open }} {child} {children} />
