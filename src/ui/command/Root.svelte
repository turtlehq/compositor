<script>
  import { Root } from '../../bits/command/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), value = $bindable(''), class: className = '', ...rest } = $props()
</script>

<Root bind:ref bind:value class={cn('flex flex-col w-full h-full overflow-hidden rounded-md bg-popover text-popover-foreground', className)} {...rest} />
