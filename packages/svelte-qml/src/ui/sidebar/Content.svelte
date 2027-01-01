<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex min-h-0 w-full flex-1 flex-col gap-2 overflow-y-auto" {...rest} />
