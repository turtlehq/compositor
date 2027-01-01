<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex items-center font-semibold leading-none tracking-tight text-base text-card-foreground" {...rest} />

