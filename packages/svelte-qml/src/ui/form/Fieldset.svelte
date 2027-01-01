<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref role="group" base="flex flex-col gap-3 w-full" {...rest} />

