<script>
  import { Root } from '../bits/aspect-ratio/index.js'
  import { cn } from './cn.js'

  let { ref = $bindable(null), ratio = 1, class: className = '', children = undefined, ...rest } = $props()
</script>

<Root bind:ref {ratio} {...rest} class={cn('overflow-hidden', className)}>
  {@render children?.()}
</Root>

