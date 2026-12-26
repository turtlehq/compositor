<script>
  import { getDialogContext } from './context.svelte.js'
  import { DIALOG_OVERLAY_MOTION } from '../mount-motion.js'

  let { children = undefined, class: className = '' } = $props()
  const ctx = getDialogContext()
  const p = ctx.presence
</script>

<box
  data-state={p.state}
  data-starting-style={p.startingStyle ? '' : undefined}
  data-ending-style={p.endingStyle ? '' : undefined}
  class={[
    'flex w-full h-full items-center justify-center bg-black/60 cursor-default above-glass',
    DIALOG_OVERLAY_MOTION,
    className,
  ]}
  onclick={(e) => {
    if (e.target === e.currentTarget) ctx.setOpen(false)
  }}>
  {@render children?.()}
</box>
