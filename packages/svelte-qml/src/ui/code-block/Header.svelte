<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<Part
  bind:ref
  data-slot="code-block-header"
  base="flex flex-row items-center justify-between gap-2 border-b border-border py-1 pl-3 pr-1"
  class={className}
  {...rest}>
  {@render children?.()}
</Part>