<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    status = undefined,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()
</script>

<Part
  bind:ref
  data-slot="trace-line"
  data-status={status}
  base={cn(
    'flex flex-row items-center gap-2 min-h-8 w-full min-w-0 rounded-md px-2 py-1 text-sm text-foreground',
    status === 'running' && 'text-muted-foreground',
    status === 'error' && 'text-destructive',
  )}
  class={className}
  {...rest}>
  {@render children?.()}
</Part>