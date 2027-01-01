<script>
  import { Content, Portal, ScrollDownButton, ScrollUpButton, Viewport } from '../../bits/select/index.js'
  import { cn } from '../cn.js'
  import { PANEL } from '../menu/classes.js'

  let { ref = $bindable(null), portalProps = {}, class: className = '', children = undefined, ...rest } = $props()
  const BUTTON = 'flex w-full h-5 shrink-0 items-center justify-center cursor-default'
</script>

<Portal {...portalProps}>
  <Content
    bind:ref
    sideOffset={4}
    collisionPadding={8}
    class={cn(PANEL, 'w-[var(--bits-anchor-width)] max-h-72 overflow-hidden', className)}
    {...rest}>
    <ScrollUpButton class={BUTTON}><icon name="chevron-up" class="size-3.5 text-muted-foreground" /></ScrollUpButton>
    <Viewport class="flex flex-col gap-0.5">{@render children?.()}</Viewport>
    <ScrollDownButton class={BUTTON}><icon name="chevron-down" class="size-3.5 text-muted-foreground" /></ScrollDownButton>
  </Content>
</Portal>
