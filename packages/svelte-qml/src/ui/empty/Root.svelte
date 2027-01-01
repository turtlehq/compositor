<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part
  bind:ref
  base="flex flex-1 flex-col items-center justify-center gap-6 rounded-lg border border-dashed border-border p-6 text-center"
  {...rest} />

