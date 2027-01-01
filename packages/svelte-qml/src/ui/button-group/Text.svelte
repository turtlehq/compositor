<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part
  bind:ref
  base="flex items-center gap-2 rounded-md border border-input bg-muted px-3 h-9 text-sm font-medium text-foreground"
  {...rest} />

