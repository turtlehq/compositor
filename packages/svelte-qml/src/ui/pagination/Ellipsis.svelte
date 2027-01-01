<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex size-9 items-center justify-center text-foreground" aria-hidden={true} {...rest}>
  <icon name="more-horizontal" class="size-4" />
</Part>
