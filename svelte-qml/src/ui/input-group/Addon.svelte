<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), align = 'inline-start', class: className = '', ...rest } = $props()
</script>

<Part
  bind:ref
  data-align={align}
  base="flex items-center gap-1.5 px-2.5 text-xs font-medium text-muted-foreground select-none shrink-0"
  class={className}
  {...rest} />

