<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref role="rowgroup" base="flex flex-col w-full border-t border-border bg-muted/50 font-medium" {...rest} />

