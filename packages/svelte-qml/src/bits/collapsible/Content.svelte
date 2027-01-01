<script>
  // Opens and closes at once: sizes don't animate in Qt (docs/motion.md).
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { collapsibleContext } from './context.js'

  let { ref = $bindable(null), forceMount = false, child = undefined, children = undefined, ...rest } = $props()

  const root = collapsibleContext.get()
  let own = $derived({
    id: root.contentId,
    'data-state': root.open ? 'open' : 'closed',
    'data-disabled': flag(root.disabled),
    'data-collapsible-content': '',
    ...rest,
  })
</script>

{#if root.open || forceMount}
  <Part bind:ref props={own} told={{ open: root.open }} {child} {children} />
{/if}
