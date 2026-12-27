<script>
  import { Root } from '../bits/input/index.js'
  import { cn } from './cn.js'

  let { ref = $bindable(null), value = $bindable(''), class: className = '', ...rest } = $props()
</script>

<Root
  bind:ref
  bind:value
  {...rest}
  class={cn(
    'h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder-muted-foreground transition-colors duration-150 focus:border-ring disabled:opacity-50',
    className,
  )} />
