<script>
  import { getDialogContext } from './context.svelte.js'

  let { children = undefined } = $props()
  const ctx = getDialogContext()
</script>

{#if ctx.presence.mounted}
  <portal>
    {@render children?.()}
  </portal>
{/if}
