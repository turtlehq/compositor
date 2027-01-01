<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref role="listitem" base="flex items-center gap-1.5" {...rest} />

