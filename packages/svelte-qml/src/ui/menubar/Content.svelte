<script>
  import { Content, Portal } from '../../bits/menubar/index.js'
  import { cn } from '../cn.js'
  import { PANEL } from '../menu/classes.js'

  let { ref = $bindable(null), portalProps = {}, class: className = '', ...rest } = $props()
</script>

<Portal {...portalProps}>
  <Content bind:ref align="start" alignOffset={-4} sideOffset={8} collisionPadding={8} class={cn(PANEL, className)} {...rest} />
</Portal>
