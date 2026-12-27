<script>
  import { Trigger } from '../../bits/tabs/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), value, class: className = '', ...rest } = $props()
</script>

<Trigger
  bind:ref
  {value}
  {...rest}
  class={cn(
    'flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors duration-150 text-muted-foreground data-[state=active]:text-foreground data-[state=inactive]:bg-transparent hover:bg-background/50 data-[state=active]:bg-background dark:hover:bg-input/50 dark:data-[state=active]:bg-input disabled:opacity-40',
    className,
  )} />
