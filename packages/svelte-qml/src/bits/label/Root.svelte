<script>
  import { pressLabel } from '#platform'
  import Part from '../Part.svelte'
  import { mergeProps } from '../merge-props.js'

  let { ref = $bindable(null), for: target = undefined, child = undefined, children = undefined, ...rest } = $props()

  let own = $derived(
    mergeProps({ for: target, 'data-label-root': '', onclick: target ? () => pressLabel(target) : undefined }, rest),
  )
</script>

<Part as="label" bind:ref props={own} {child} {children} />
