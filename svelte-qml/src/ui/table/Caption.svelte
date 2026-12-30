<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex items-center justify-center mt-4 text-xs text-muted-foreground" {...rest} />

