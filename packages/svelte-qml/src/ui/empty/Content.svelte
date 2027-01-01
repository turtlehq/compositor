<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex flex-col items-center gap-4 w-full max-w-sm text-sm" {...rest} />

