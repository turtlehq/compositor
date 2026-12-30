<script>
  import { Root } from '../bits/label/index.js'
  import { cn } from './cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<Root
  bind:ref
  {...rest}
  class={cn('flex items-center gap-2 text-sm font-medium leading-none text-foreground select-none data-[disabled]:opacity-50', className)}>
  {@render children?.()}
</Root>

