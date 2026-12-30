<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part
  bind:ref
  role="group"
  base="flex items-center w-full min-w-0 min-h-9 rounded-md border border-input bg-background transition-colors duration-150"
  {...rest} />

