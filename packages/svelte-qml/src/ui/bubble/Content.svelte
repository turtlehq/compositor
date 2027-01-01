<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<Part bind:ref data-slot="bubble-content" base="min-w-0 text-left whitespace-pre-wrap" class={className} {...rest}>
  {@render children?.()}
</Part>