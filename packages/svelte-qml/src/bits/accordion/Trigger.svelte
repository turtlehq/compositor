<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { accordionContext, accordionItemContext } from './context.js'

  let { ref = $bindable(null), disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const accordion = accordionContext.get()
  const item = accordionItemContext.get()
  let isDisabled = $derived(Boolean(disabled || item.disabled))

  const attach = accordion.roving.item(() => item.value, { disabled: () => isDisabled })

  let own = $derived(
    mergeProps(
      {
        id: item.triggerId,
        type: 'button',
        'aria-expanded': item.open,
        'aria-controls': item.contentId,
        'data-state': item.open ? 'open' : 'closed',
        'data-value': item.value,
        'data-orientation': accordion.orientation,
        'data-disabled': flag(isDisabled),
        'data-accordion-trigger': '',
        // Unlike tabs, Tab stops at every one.
        tabindex: isDisabled ? -1 : 0,
        disabled: isDisabled,
        onclick: () => {
          if (!isDisabled) accordion.toggle(item.value)
        },
        onkeydown: (event) => {
          accordion.roving.activeId = item.value
          accordion.roving.handleKeyDown(event)
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} told={{ open: item.open }} {child} {children} />
