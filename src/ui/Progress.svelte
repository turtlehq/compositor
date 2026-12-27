<script>
  import { Root } from '../bits/progress/index.js'
  import { cn } from './cn.js'

  let { ref = $bindable(null), value = 0, min = 0, max = 100, class: className = '', ...rest } = $props()

  let indeterminate = $derived(value === null || value === undefined)
  let pct = $derived(
    indeterminate ? 0 : Math.round(Math.max(0, Math.min(100, ((value - min) / (max - min || 1)) * 100)) * 10) / 10,
  )
</script>

<Root
  bind:ref
  {value}
  {min}
  {max}
  {...rest}
  class={cn('relative flex h-2 w-full overflow-hidden rounded-full bg-primary/20', className)}>
  <box
    data-progress-indicator=""
    class={[
      'h-full rounded-full bg-primary transition-all duration-150',
      indeterminate ? 'w-1/3 animate-pulse' : `w-[${pct}%]`,
    ]} />
</Root>

