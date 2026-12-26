<script>
  import { Root, Portal, Content } from './dropdown/index.js'

  let {
    open = $bindable(false),
    anchor = null,
    items = [],
    side = 'bottom',
    align = 'start',
    sideOffset = 6,
    onSelect = undefined,
    onOpenChange = undefined,
    class: className = '',
  } = $props()
</script>

<Root bind:open {anchor} {side} {align} {sideOffset} {onOpenChange}>
  <Portal>
    <Content {items} {onSelect} class={className} />
  </Portal>
</Root>
