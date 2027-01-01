<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part
  bind:ref
  role="row"
  base="flex flex-row items-center w-full border-b border-border transition-colors duration-150 hover:bg-muted/50 data-[state=selected]:bg-muted"
  {...rest} />

