<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex items-center justify-center text-base font-medium tracking-tight text-foreground" {...rest} />

