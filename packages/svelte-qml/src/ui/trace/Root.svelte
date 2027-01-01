<script>
  import Part from '../Part.svelte'
  import { traceContext } from './context.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()

  traceContext.set({})
</script>

<Part
  bind:ref
  data-slot="trace"
  base="flex flex-col gap-1 w-full min-w-0"
  class={className}
  {...rest}>
  {@render children?.()}
</Part>