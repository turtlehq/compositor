<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex flex-col font-medium leading-none tracking-tight text-sm" {...rest} />

