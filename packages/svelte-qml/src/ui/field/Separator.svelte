<script>
  import Part from '../Part.svelte'
  import Separator from '../Separator.svelte'

  let { ref = $bindable(null), children = undefined, ...rest } = $props()
</script>

<Part bind:ref base="flex items-center gap-2 w-full my-1" {...rest}>
  <Separator class="flex-1" />
  {#if children}
    {@render children()}
    <Separator class="flex-1" />
  {/if}
</Part>

