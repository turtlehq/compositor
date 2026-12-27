<script>
  // Over everything else on the page, while the panel is there.
  import { popupContext } from './popup.svelte.js'

  let { disabled = false, children = undefined } = $props()
  const popup = popupContext.get()
</script>

{#if popup.presence.mounted}
  {#if disabled}
    {@render children?.()}
  {:else}
    <portal>{@render children?.()}</portal>
  {/if}
{/if}
