<script>
  import { getPopoverContext } from './context.svelte.js'

  let { children = undefined } = $props()
  const ctx = getPopoverContext()
</script>

{#if ctx.presence.mounted}
  <portal>
    {@render children?.()}
  </portal>
{/if}
