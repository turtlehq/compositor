<script>
  import { Trigger } from '../../bits/navigation-menu/index.js'
  import { cn } from '../cn.js'
  import { navigationMenuTriggerStyle } from './classes.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<Trigger bind:ref class={cn(navigationMenuTriggerStyle(), 'group', className)} {...rest}>
  {@render children?.()}
  <icon name="chevron-down" class="size-3 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180" />
</Trigger>
