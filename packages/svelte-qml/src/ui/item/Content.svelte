<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex flex-1 flex-col gap-1 min-w-0" {...rest} />

