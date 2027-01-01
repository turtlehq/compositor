<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), children = undefined, ...rest } = $props()
</script>

<Part bind:ref role="presentation" aria-hidden={true} base="flex items-center text-muted-foreground" {...rest}>
  {#if children}
    {@render children()}
  {:else}
    <icon name="chevron-right" class="size-3.5" />
  {/if}
</Part>

