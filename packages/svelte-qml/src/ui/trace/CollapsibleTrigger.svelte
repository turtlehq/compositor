<script>
  import { Trigger } from '../../bits/collapsible/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()
</script>

<Trigger
  bind:ref
  data-slot="trace-collapsible-trigger"
  class={cn('flex w-full min-w-0 text-left rounded-md hover:bg-muted/50', className)}
  {...rest}>
  {@render children?.()}
</Trigger>