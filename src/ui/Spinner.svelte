<script>
  import Part from './Part.svelte'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Part
  bind:ref
  role="status"
  aria-label="Loading"
  base="flex items-center justify-center size-4 text-muted-foreground"
  class={className}
  {...rest}>
  <icon name="loader" class="size-full animate-spin" />
</Part>

