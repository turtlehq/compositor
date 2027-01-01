<script>
  // Opens and closes at once: sizes don't animate in Qt (docs/motion.md).
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { accordionContext, accordionItemContext } from './context.js'

  let { ref = $bindable(null), forceMount = false, child = undefined, children = undefined, ...rest } = $props()

  const accordion = accordionContext.get()
  const item = accordionItemContext.get()
  let own = $derived({
    id: item.contentId,
    role: 'region',
    'aria-labelledby': item.triggerId,
    'data-state': item.open ? 'open' : 'closed',
    'data-disabled': flag(item.disabled),
    'data-orientation': accordion.orientation,
    'data-accordion-content': '',
    ...rest,
  })
</script>

{#if item.open || forceMount}
  <Part bind:ref props={own} told={{ open: item.open }} {child} {children} />
{/if}
