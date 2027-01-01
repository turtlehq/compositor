<script>
  import { Root } from '../../bits/textarea/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), value = $bindable(''), class: className = '', ...rest } = $props()
</script>

<Root
  bind:ref
  bind:value
  {...rest}
  class={cn('flex-1 min-h-16 min-w-0 border-0 bg-transparent px-2.5 py-2 text-sm text-foreground placeholder-muted-foreground disabled:opacity-50', className)} />

