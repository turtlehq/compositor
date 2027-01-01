<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="relative flex w-full min-w-0 flex-col p-2" {...rest} />
