<script>
  import { getDatePickerContext } from './context.svelte.js'
  import { registerDismissableLayer } from '../behaviors/dismissable.svelte.js'
  import { bindFloatingPosition } from '../behaviors/floating.svelte.js'
  import { POPOVER_CONTENT_MOTION } from '../mount-motion.js'
  import * as Calendar from '../calendar/index.js'

  let { class: className = '' } = $props()

  const ctx = getDatePickerContext()
  const p = ctx.presence
  let contentEl = null
  // In Qt only an element that listens catches a click. Otherwise it would reach what is
  // behind the panel.
  const swallow = () => {}
  let pos = $state({ x: 16, y: 16, side: 'bottom', align: 'start' })

  function attachPicker(node) {
    contentEl = node
    const offFloat = bindFloatingPosition(
      () => ctx.getAnchor(),
      () => contentEl,
      () => ({ side: ctx.side, align: ctx.align, sideOffset: ctx.sideOffset }),
      (next) => {
        pos = next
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

  function onPlaceholderChange(next) {
    ctx.setPlaceholder(next)
  }
</script>

{#if p.mounted}
  <box
    {@attach attachPicker}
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
      'absolute z-50 flex flex-col cursor-default p-2 rounded-xl glass bg-popover border border-border shadow-xl opacity-100',
      POPOVER_CONTENT_MOTION,
      className,
    ]}>
    <Calendar.Root
      value={ctx.value}
      placeholder={ctx.placeholder}
      onValueChange={(v) => ctx.pickDate(v)}
      {onPlaceholderChange}>
      <Calendar.Header />
      <Calendar.Grid class="w-64 border-0 p-0 bg-transparent" />
    </Calendar.Root>
  </box>
{/if}
