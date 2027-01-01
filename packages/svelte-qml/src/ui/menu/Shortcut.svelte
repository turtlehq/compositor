<script>
  // At the far end of an item. Holds a <text>.
  import { cn } from '../cn.js'

  let { class: className = '', children = undefined, ...rest } = $props()
</script>

<box class="flex-1" />
<box class={cn('flex text-xs font-mono text-muted-foreground', className)} {...rest}>{@render children?.()}</box>
