<script>
  import { getPopoverContext } from './context.svelte.js'
  import { registerDismissableLayer } from '../behaviors/dismissable.svelte.js'
  import { bindFloatingPosition } from '../behaviors/floating.svelte.js'
  import { syncAnchorWidthVar } from '../behaviors/anchor-css-vars.js'
  import { POPOVER_CONTENT_MOTION } from '../mount-motion.js'

  let { children = undefined, class: className = '' } = $props()

  const ctx = getPopoverContext()
  const p = ctx.presence
  let contentEl = null
  // In Qt only an element that listens catches a click. Otherwise it would reach what is
  // behind the panel.
  const swallow = () => {}
  let pos = $state({ x: 16, y: 16, side: 'bottom', align: 'start' })

  function attachPopover(node) {
    contentEl = node
    const offFloat = bindFloatingPosition(
      () => ctx.getAnchor(),
      () => contentEl,
      () => ({ side: ctx.side, align: ctx.align, sideOffset: ctx.sideOffset }),
      (next) => {
        pos = next
        syncAnchorWidthVar(contentEl, ctx.getAnchor())
      },
    )

    const unsubDismiss = registerDismissableLayer({
      getContent: () => contentEl,
      getTrigger: () => ctx.getAnchor(),
      onDismiss: () => ctx.setOpen(false),
    })

    return () => {
      offFloat()
      unsubDismiss()
      if (contentEl === node) contentEl = null
    }
  }
</script>

{#if p.mounted}
  <box
    {@attach attachPopover}
    role="dialog"
    data-state={p.state}
    data-starting-style={p.startingStyle ? '' : undefined}
    data-ending-style={p.endingStyle ? '' : undefined}
    data-side={pos.side}
    data-align={pos.align}
    x={pos.x}
    y={pos.y}
    onclick={swallow}
    class={[
      'absolute z-50 flex flex-col cursor-default p-3 rounded-xl glass bg-popover border border-border shadow-xl gap-2',
      POPOVER_CONTENT_MOTION,
      'opacity-100',
      className,
    ]}>
    {#if children}
      {@render children({ close: () => ctx.setOpen(false) })}
    {/if}
  </box>
{/if}
