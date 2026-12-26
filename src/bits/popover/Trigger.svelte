<script>
  import { getPopoverContext } from './context.svelte.js'
  import { buildPopoverTriggerSpread } from '../spread-contract.js'

  let { child = undefined } = $props()
  const ctx = getPopoverContext()

  function attachTrigger(node) {
    ctx.setTriggerAnchor(node)
    return () => ctx.clearTriggerAnchor(node)
  }

  function triggerProps(extra = {}) {
    return buildPopoverTriggerSpread(ctx, extra)
  }
</script>

{#if child}
  {@render child({ props: triggerProps(), attachTrigger })}
{/if}
