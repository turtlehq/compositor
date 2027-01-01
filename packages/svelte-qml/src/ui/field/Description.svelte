<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex text-xs text-muted-foreground leading-normal" {...rest} />

