<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    size = 'default',
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let compact = $derived(size === 'sm')
</script>

<Part
  bind:ref
  data-slot="code-block"
  data-size={size}
  base={cn(
    'flex w-full min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-muted',
    compact && 'text-xs',
  )}
  class={className}
  {...rest}>
  {@render children?.()}
</Part>