<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part bind:ref base="flex flex-col gap-6 rounded-xl border border-border bg-card py-6 text-card-foreground shadow-sm" {...rest} />

