<script>
  import { getTooltipContext } from './context.svelte.js'
  import { buildTooltipTriggerSpread } from '../spread-contract.js'

  let { child = undefined } = $props()
  const ctx = getTooltipContext()

  function attachTrigger(node) {
    ctx.setTriggerEl(node)
    return () => {
      ctx.close()
      ctx.clearTriggerEl(node)
    }
  }

  function triggerProps(extra = {}) {
    return buildTooltipTriggerSpread(ctx, extra)
  }
</script>

{#if child}
  {@render child({ props: triggerProps(), attachTrigger })}
{/if}
