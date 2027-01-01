<script>
  import { Root } from '../../bits/input/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), value = $bindable(''), class: className = '', ...rest } = $props()
</script>

<Root
  bind:ref
  bind:value
  {...rest}
  class={cn('flex-1 h-9 min-w-0 border-0 bg-transparent px-2.5 text-sm text-foreground placeholder-muted-foreground disabled:opacity-50', className)} />

