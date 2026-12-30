<script>
  import { Content, Portal } from '../../bits/popover/index.js'
  import { POPOVER_CONTENT_MOTION } from '../../bits/mount-motion.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), sideOffset = 4, portalProps = {}, class: className = '', ...rest } = $props()
</script>

<Portal {...portalProps}>
  <Content
    bind:ref
    {sideOffset}
    collisionPadding={8}
    class={cn(`z-50 flex flex-col gap-2 w-72 p-4 rounded-xl glass bg-popover border border-border shadow-2xl cursor-default outline-none opacity-100 ${POPOVER_CONTENT_MOTION}`, className)}
    {...rest} />
</Portal>
