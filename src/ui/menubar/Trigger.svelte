<script>
  import { Trigger } from '../../bits/menubar/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Trigger
  bind:ref
  class={cn(
    'flex items-center px-2 py-1 rounded-sm text-sm font-medium cursor-default outline-none text-foreground data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[state=open]:bg-accent data-[state=open]:text-accent-foreground disabled:opacity-40',
    className,
  )}
  {...rest} />
