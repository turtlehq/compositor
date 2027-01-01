<script>
  import { Header, Trigger } from '../../bits/accordion/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), level = 3, class: className = '', children = undefined, ...rest } = $props()
</script>

<Header {level} class="flex w-full">
  <Trigger
    bind:ref
    {...rest}
    class={cn(
      'group flex flex-1 items-center justify-between gap-4 py-3 text-left text-sm font-medium text-foreground transition-colors duration-150 hover:opacity-80 disabled:opacity-50',
      className,
    )}>
    {@render children?.()}
    <icon
      name="chevron-down"
      class="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-180" />
  </Trigger>
</Header>

