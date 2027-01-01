<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part
  bind:ref
  role="columnheader"
  base="flex flex-1 min-w-0 overflow-hidden items-center h-10 px-2 text-left text-xs font-medium text-muted-foreground"
  {...rest} />

