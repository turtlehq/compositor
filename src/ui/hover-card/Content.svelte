<script>
  import { Content, Portal } from '../../bits/link-preview/index.js'
  import { POPOVER_CONTENT_MOTION } from '../../bits/mount-motion.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), side = 'bottom', sideOffset = 4, portalProps = {}, class: className = '', ...rest } = $props()
</script>

<Portal {...portalProps}>
  <Content
    bind:ref
    {side}
    {sideOffset}
    collisionPadding={8}
    class={cn(`flex flex-col gap-1.5 w-64 p-4 rounded-xl glass bg-popover border border-border shadow-2xl cursor-default outline-none ${POPOVER_CONTENT_MOTION}`, className)}
    {...rest} />
</Portal>
