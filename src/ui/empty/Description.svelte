<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex items-center justify-center text-sm text-muted-foreground leading-relaxed" {...rest} />

