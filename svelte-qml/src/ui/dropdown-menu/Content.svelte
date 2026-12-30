<script>
  import { Content, Portal } from '../../bits/dropdown-menu/index.js'
  import { cn } from '../cn.js'
  import { PANEL } from '../menu/classes.js'

  let { ref = $bindable(null), portalProps = {}, class: className = '', ...rest } = $props()
</script>

<Portal {...portalProps}>
  <Content bind:ref align="start" sideOffset={6} collisionPadding={8} class={cn(PANEL, className)} {...rest} />
</Portal>
