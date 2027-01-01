<script>
  import { SubContent } from '../../bits/menu/parts.js'
  import { cn } from '../cn.js'
  import { PANEL } from './classes.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<SubContent bind:ref align="start" sideOffset={4} alignOffset={-5} collisionPadding={8} class={cn(PANEL, 'w-40', className)} {...rest} />
