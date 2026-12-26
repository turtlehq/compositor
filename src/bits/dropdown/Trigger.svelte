<script>
  import { getDropdownContext } from './context.svelte.js'
  import { buildDropdownTriggerSpread } from '../spread-contract.js'

  let { child = undefined } = $props()
  const ctx = getDropdownContext()

  function attachTrigger(node) {
    ctx.setTriggerAnchor(node)
    return () => ctx.clearTriggerAnchor(node)
  }

  function triggerProps(extra = {}) {
    return buildDropdownTriggerSpread(ctx, extra)
  }
</script>

{#if child}
  {@render child({ props: triggerProps(), attachTrigger })}
{/if}
