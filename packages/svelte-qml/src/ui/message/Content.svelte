<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<Part
  bind:ref
  data-slot="message-content"
  base="flex w-full min-w-0 max-w-[min(100%,42rem)] flex-col gap-3"
  class={className}
  {...rest}>
  {@render children?.()}
</Part>