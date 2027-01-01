<script>
  import { Content, Portal } from '../../bits/dialog/index.js'
  import { cn } from '../cn.js'
  import { PANEL } from './classes.js'
  import Overlay from './Overlay.svelte'
  import CloseButton from './CloseButton.svelte'

  let { ref = $bindable(null), portalProps = {}, showCloseButton = true, class: className = '', children = undefined, ...rest } = $props()
</script>

<Portal {...portalProps}>
  <Overlay>
    <Content bind:ref class={cn(PANEL, className)} {...rest}>
      {@render children?.()}
      {#if showCloseButton}<CloseButton class="absolute right-3 top-3" />{/if}
    </Content>
  </Overlay>
</Portal>
