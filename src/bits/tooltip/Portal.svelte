<script>
  import { getTooltipContext } from './context.svelte.js'

  let { children = undefined } = $props()
  const ctx = getTooltipContext()
</script>

{#if ctx.open}
  <portal>
    {@render children?.()}
  </portal>
{/if}
