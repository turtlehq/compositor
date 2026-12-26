<script>
  import { onWindowKeyDown } from '#platform'
  import { getTooltipContext } from './context.svelte.js'
  import { bindFloatingPosition } from '../behaviors/floating.svelte.js'

  let { children = undefined, class: className = '' } = $props()

  const ctx = getTooltipContext()
  let contentEl = null
  let pos = $state({ x: 0, y: 0, side: 'top', align: 'center' })

  function attachTooltip(node) {
    contentEl = node
    const offFloat = bindFloatingPosition(
      () => ctx.getTriggerEl(),
      () => contentEl,
      () => ({ side: ctx.side, align: ctx.align, sideOffset: ctx.sideOffset }),
      (next) => {
        pos = next
      },
    )
    const unsubEsc = onWindowKeyDown((ev) => {
      if (ev.key === 'Escape') ctx.close()
    })
    return () => {
      offFloat()
      unsubEsc()
      if (contentEl === node) contentEl = null
    }
  }
</script>

<box
  {@attach attachTooltip}
  role="tooltip"
  id="tooltip"
  data-state={ctx.dataState}
  data-side={pos.side}
  x={pos.x}
  y={pos.y}
  class={[
    'absolute px-2.5 py-1 rounded-md above-glass bg-popover border border-border shadow-lg pointer-events-none max-w-xs',
    className,
  ]}>
  {#if children}
    {@render children()}
  {/if}
</box>
