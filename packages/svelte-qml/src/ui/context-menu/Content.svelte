<script>
  import { Content, Portal } from '../../bits/context-menu/index.js'
  import { cn } from '../cn.js'
  import { PANEL } from '../menu/classes.js'

  let { ref = $bindable(null), portalProps = {}, class: className = '', ...rest } = $props()
</script>

<Portal {...portalProps}>
  <Content bind:ref side="bottom" align="start" sideOffset={2} collisionPadding={8} class={cn(PANEL, className)} {...rest} />
</Portal>
