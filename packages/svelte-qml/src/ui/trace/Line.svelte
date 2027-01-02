<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'
  import { normalizeStatus } from './model.js'

  let {
    ref = $bindable(null),
    status = undefined,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let key = $derived(status == null || status === '' ? undefined : normalizeStatus(status))
</script>

<Part
  bind:ref
  data-slot="trace-line"
  data-status={key}
  base={cn(
    'flex flex-row items-center gap-2 min-h-8 w-full min-w-0 rounded-md px-2 py-1 text-sm text-foreground',
    key === 'running' && 'text-muted-foreground',
    (key === 'error' || key === 'rejected') && 'text-destructive',
  )}
  class={className}
  {...rest}>
  {@render children?.()}
</Part>
