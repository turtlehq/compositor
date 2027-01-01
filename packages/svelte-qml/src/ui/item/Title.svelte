<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex items-center gap-2 w-fit text-sm font-medium leading-snug text-foreground" {...rest} />

