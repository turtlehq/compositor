<script>
  import { Root } from '../../bits/button/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), href = undefined, class: className = '', ...rest } = $props()
</script>

<Root
  bind:ref
  {href}
  role="link"
  {...rest}
  class={cn('flex items-center text-sm text-muted-foreground hover:text-foreground transition-colors duration-150', className)} />

