<script>
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { accordionContext, accordionItemContext } from './context.js'

  let {
    ref = $bindable(null),
    value = uniqueId('accordion-item'),
    disabled = false,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const accordion = accordionContext.get()
  let isDisabled = $derived(Boolean(disabled || accordion.disabled))
  let open = $derived(accordion.isOpen(value))

  const id = uniqueId('accordion')
  accordionItemContext.set({
    triggerId: `${id}-trigger`,
    contentId: `${id}-content`,
    get value() {
      return value
    },
    get disabled() {
      return isDisabled
    },
    get open() {
      return open
    },
  })

  let own = $derived({
    'data-state': open ? 'open' : 'closed',
    'data-disabled': flag(isDisabled),
    'data-orientation': accordion.orientation,
    'data-accordion-item': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} told={{ open }} {child} {children} />
