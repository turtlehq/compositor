<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref role="table" base="flex flex-col w-full text-sm text-foreground" {...rest} />

