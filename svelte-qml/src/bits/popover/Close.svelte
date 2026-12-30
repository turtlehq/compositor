<script>
  import Part from '../Part.svelte'
  import { mergeProps } from '../merge-props.js'
  import { popoverContext } from './popover.svelte.js'

  let { ref = $bindable(null), child = undefined, children = undefined, ...rest } = $props()

  const { popup } = popoverContext.get()
  let own = $derived(mergeProps({ type: 'button', 'data-popover-close': '', onclick: () => popup.close() }, rest))
</script>

<Part as="button" bind:ref props={own} {child} {children} />
