<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<Part
  bind:ref
  data-slot="trace-title"
  base="flex-1 min-w-0 text-left text-sm font-medium truncate"
  class={className}
  {...rest}>
  {@render children?.()}
</Part>