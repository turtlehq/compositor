<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref role="rowgroup" base="flex flex-col w-full border-b border-border" {...rest} />

