<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    align = 'start',
    variant = 'default',
    class: className = '',
    children = undefined,
    ...rest
  } = $props()
</script>

<Part
  bind:ref
  data-slot="bubble"
  data-align={align}
  data-variant={variant}
  base={cn(
    'flex w-fit max-w-[85%] min-w-0 rounded-lg px-3 py-2 text-sm text-foreground',
    variant === 'muted' && 'bg-muted',
    variant === 'default' && 'bg-card border border-border',
    align === 'end' && 'self-end',
  )}
  class={className}
  {...rest}>
  {@render children?.()}
</Part>