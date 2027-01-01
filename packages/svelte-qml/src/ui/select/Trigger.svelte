<script>
  import { Trigger } from '../../bits/select/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), size = 'default', class: className = '', children = undefined, ...rest } = $props()
</script>

<Trigger
  bind:ref
  data-size={size}
  class={cn(
    'flex w-full items-center justify-between gap-2 px-3 rounded-md border border-input bg-background text-sm text-foreground cursor-default data-[size=default]:h-9 data-[size=sm]:h-8 data-[placeholder]:text-muted-foreground disabled:opacity-50',
    className,
  )}
  {...rest}>
  {@render children?.()}
  <icon name="chevron-down" class="size-4 shrink-0 text-muted-foreground" />
</Trigger>
