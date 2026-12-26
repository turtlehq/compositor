<script>
  import Part from './Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="rounded-md bg-accent motion-safe:animate-pulse" {...rest} />
