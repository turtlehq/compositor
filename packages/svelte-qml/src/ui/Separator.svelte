<script>
  import { Root } from '../bits/separator/index.js'
  import { cn } from './cn.js'

  let { ref = $bindable(null), orientation = 'horizontal', class: className = '', ...rest } = $props()
</script>

<Root
  bind:ref
  {orientation}
  {...rest}
  class={cn('shrink-0 bg-border', orientation === 'vertical' ? 'w-px self-stretch' : 'h-px w-full', className)} />
