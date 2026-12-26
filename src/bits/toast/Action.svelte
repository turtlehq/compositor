<script>
  let { altText = '', onclick = undefined, class: className = '', children = undefined } = $props()
</script>

<button
  type="button"
  class={['px-2 py-1 rounded-md bg-secondary hover:bg-secondary/80 border border-border', className]}
  {onclick}>
  <text class="text-secondary-foreground text-xs font-medium">{altText}</text>
  {#if children}
    {@render children()}
  {/if}
</button>
