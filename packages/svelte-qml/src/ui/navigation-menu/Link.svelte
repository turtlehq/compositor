<script>
  import { Link } from '../../bits/navigation-menu/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Link bind:ref class={cn('flex flex-col items-start gap-1 w-full p-2 rounded-md text-sm text-popover-foreground hover:bg-accent data-[active]:bg-accent/60 cursor-default', className)} {...rest} />
