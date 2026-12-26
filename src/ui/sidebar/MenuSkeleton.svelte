<script>
  import Part from '../Part.svelte'
  import Skeleton from '../Skeleton.svelte'

  let { ref = $bindable(null), showIcon = false, ...rest } = $props()

  // Lines of different lengths look more like the names that will come.
  const width = 90 + Math.floor(Math.random() * 90)
</script>

<Part bind:ref base="flex h-8 items-center gap-2 rounded-md px-2" {...rest}>
  {#if showIcon}
    <Skeleton class="size-4 shrink-0 bg-sidebar-accent" />
  {/if}
  <Skeleton class={`h-4 w-[${width}px] bg-sidebar-accent`} />
</Part>
