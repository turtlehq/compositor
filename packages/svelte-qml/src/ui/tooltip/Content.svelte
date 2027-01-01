<script>
  import { Arrow, Content, Portal } from '../../bits/tooltip/index.js'
  import { POPOVER_CONTENT_MOTION } from '../../bits/mount-motion.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), sideOffset = 8, portalProps = {}, arrow = true, class: className = '', children = undefined, ...rest } = $props()
</script>

<Portal {...portalProps}>
  <Content
    bind:ref
    {sideOffset}
    collisionPadding={8}
    class={cn(`z-50 flex items-center px-2.5 py-1 max-w-xs rounded-md above-glass bg-popover border border-border shadow-lg cursor-default opacity-100 text-xs text-popover-foreground ${POPOVER_CONTENT_MOTION}`, className)}
    {...rest}>
    {#if arrow}<Arrow class="bg-popover" />{/if}
    {@render children?.()}
  </Content>
</Portal>
