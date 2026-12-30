<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part
  bind:ref
  base="flex items-center justify-center gap-1 h-5 min-w-5 w-fit px-1.5 rounded border border-border bg-muted text-xs font-medium text-muted-foreground select-none"
  {...rest} />

