<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref role="navigation" aria-label="breadcrumb" base="flex items-center" {...rest} />

