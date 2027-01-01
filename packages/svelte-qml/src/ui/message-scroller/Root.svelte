<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<Part
  bind:ref
  data-slot="message-scroller"
  base="relative flex min-h-0 flex-1 flex-col w-full"
  class={className}
  {...rest}>
  {@render children?.()}
</Part>