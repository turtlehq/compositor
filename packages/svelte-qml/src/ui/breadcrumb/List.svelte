<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref role="list" base="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground" {...rest} />

