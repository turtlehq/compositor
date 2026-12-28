<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref role="cell" base="flex flex-1 min-w-0 overflow-hidden items-center p-2 text-sm text-foreground" {...rest} />

