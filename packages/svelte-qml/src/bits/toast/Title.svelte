<script>
  let { class: className = '', children = undefined } = $props()
</script>

<text class={['text-popover-foreground text-xs font-semibold', className]}>
  {#if children}
    {@render children()}
  {/if}
</text>
