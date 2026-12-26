<script>
  let { class: className = '', children = undefined } = $props()
</script>

<text class={['text-muted-foreground text-xs leading-relaxed', className]}>
  {#if children}
    {@render children()}
  {/if}
</text>
