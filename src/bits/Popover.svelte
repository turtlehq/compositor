<script>
  import { Root, Portal, Content } from './popover/index.js'

  let {
    open = $bindable(false),
    anchor = null,
    side = 'bottom',
    align = 'start',
    sideOffset = 6,
    onOpenChange = undefined,
    children = undefined,
    class: className = '',
  } = $props()
</script>

<Root bind:open {anchor} {side} {align} {sideOffset} {onOpenChange}>
  <Portal>
    <Content class={className}>
      {#if children}
        {@render children({ close: () => (open = false) })}
      {/if}
    </Content>
  </Portal>
</Root>
