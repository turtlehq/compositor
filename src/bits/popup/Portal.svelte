<script>
  // Over everything else on the page, while the panel is there.
  // Each family has its own around this one, as its panel may be inside another's root.
  let { popup, disabled = false, children = undefined } = $props()
</script>

{#if popup.presence.mounted}
  {#if disabled}
    {@render children?.()}
  {:else}
    <portal>{@render children?.()}</portal>
  {/if}
{/if}
