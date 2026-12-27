<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex flex-col gap-2 p-4 mt-auto" {...rest} />

