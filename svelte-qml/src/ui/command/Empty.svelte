<script>
  import { Empty } from '../../bits/command/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Empty bind:ref class={cn('flex justify-center py-6 text-sm text-popover-foreground', className)} {...rest} />
