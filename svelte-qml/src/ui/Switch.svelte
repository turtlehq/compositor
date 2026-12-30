<script>
  import { Root, Thumb } from '../bits/switch/index.js'
  import { cn } from './cn.js'

  let { ref = $bindable(null), checked = $bindable(false), class: className = '', ...rest } = $props()
</script>

<Root
  bind:ref
  bind:checked
  {...rest}
  class={cn(
    'flex items-center w-10 h-5 px-0.5 rounded-full border transition-colors duration-150 data-[state=checked]:bg-primary data-[state=checked]:border-primary data-[state=unchecked]:bg-input data-[state=unchecked]:border-border disabled:opacity-40',
    className,
  )}>
  <Thumb
    class="size-4 rounded-full motion-safe:transition-transform motion-safe:duration-150 data-[state=checked]:translate-x-5 data-[state=checked]:bg-primary-foreground data-[state=unchecked]:bg-background dark:data-[state=unchecked]:bg-foreground" />
</Root>
