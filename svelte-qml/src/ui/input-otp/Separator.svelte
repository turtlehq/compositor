<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), children = undefined, ...rest } = $props()
</script>

<Part bind:ref base="flex items-center text-muted-foreground" role="separator" {...rest}>
  {#if children}
    {@render children()}
  {:else}
    <icon name="minus" class="size-4" />
  {/if}
</Part>
