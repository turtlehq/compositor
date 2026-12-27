<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex flex-col gap-1 text-xs text-muted-foreground leading-relaxed" {...rest} />

