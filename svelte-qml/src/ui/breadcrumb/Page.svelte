<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ...rest } = $props()
</script>

<Part
  bind:ref
  role="link"
  aria-disabled={true}
  aria-current="page"
  base="flex items-center text-sm font-normal text-foreground"
  {...rest} />

