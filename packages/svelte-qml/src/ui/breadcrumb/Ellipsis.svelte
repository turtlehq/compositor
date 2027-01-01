<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref role="presentation" aria-hidden={true} base="flex size-6 items-center justify-center text-muted-foreground" {...rest}>
  <icon name="more-horizontal" class="size-4" />
</Part>

