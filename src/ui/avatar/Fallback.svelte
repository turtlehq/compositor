<script>
  import { Fallback } from '../../bits/avatar/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Fallback
  bind:ref
  {...rest}
  class={cn('flex size-full items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground', className)} />

