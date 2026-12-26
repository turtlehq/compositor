<script>
  let { label = '', class: className = '', children = undefined } = $props()
</script>

<box role="columnheader" class={['flex flex-1 items-center justify-center py-1', className]}>
  {#if children}
    {@render children()}
  {:else}
    <text class="text-muted-foreground text-xs font-medium">{label}</text>
  {/if}
</box>
