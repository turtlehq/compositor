<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    align = 'start',
    class: className = '',
    children = undefined,
    ...rest
  } = $props()
</script>

<Part
  bind:ref
  data-slot="message"
  data-align={align}
  base={cn(
    'flex w-full min-w-0 flex-col',
    align === 'end' && 'items-end',
    align === 'start' && 'items-start',
  )}
  class={className}
  {...rest}>
  {@render children?.()}
</Part>