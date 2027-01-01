<script>
  import { cn } from '../cn.js'
  import { HEADING } from './classes.js'

  let { inset = false, class: className = '', children = undefined, ...rest } = $props()
</script>

<box class={cn('flex', HEADING, inset && 'pl-8', className)} {...rest}>{@render children?.()}</box>
