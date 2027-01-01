<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<Part
  bind:ref
  data-slot="trace-icon"
  base="flex shrink-0 items-center justify-center size-4 text-muted-foreground"
  class={className}
  {...rest}>
  {@render children?.()}
</Part>