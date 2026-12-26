<script>
  import { getDropdownContext } from './context.svelte.js'

  let { children = undefined } = $props()
  const ctx = getDropdownContext()
</script>

{#if ctx.open}
  <portal>
    {@render children?.()}
  </portal>
{/if}
