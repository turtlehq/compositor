<script>
  import { Content, Portal } from '../../bits/alert-dialog/index.js'
  import { cn } from '../cn.js'
  import { PANEL } from '../dialog/classes.js'
  import Overlay from '../dialog/Overlay.svelte'

  let { ref = $bindable(null), portalProps = {}, class: className = '', children = undefined, ...rest } = $props()
</script>

<Portal {...portalProps}>
  <Overlay>
    <Content bind:ref class={cn(PANEL, className)} {...rest}>
      {@render children?.()}
    </Content>
  </Overlay>
</Portal>
