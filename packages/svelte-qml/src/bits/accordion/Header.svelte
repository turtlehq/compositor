<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { accordionContext, accordionItemContext } from './context.js'

  let { ref = $bindable(null), level = 3, child = undefined, children = undefined, ...rest } = $props()

  const accordion = accordionContext.get()
  const item = accordionItemContext.get()
  let own = $derived({
    role: 'heading',
    'aria-level': level,
    'data-heading-level': level,
    'data-state': item.open ? 'open' : 'closed',
    'data-disabled': flag(item.disabled),
    'data-orientation': accordion.orientation,
    'data-accordion-header': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
