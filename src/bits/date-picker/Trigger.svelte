<script>
  import { getDatePickerContext } from './context.svelte.js'
  import { buildDatePickerTriggerSpread } from '../spread-contract.js'

  let { child = undefined, placeholderLabel = 'Pick a date' } = $props()
  const ctx = getDatePickerContext()

  function attachTrigger(node) {
    ctx.setTriggerAnchor(node)
    return () => ctx.clearTriggerAnchor(node)
  }

  function triggerProps(extra = {}) {
    return buildDatePickerTriggerSpread(ctx, extra)
  }
</script>

{#if child}
  {@render child({ props: triggerProps(), attachTrigger, value: ctx.value, placeholderLabel })}
{/if}