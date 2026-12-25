<script>
  import { onWindowKeyDown } from '#platform'
  import { bindFloatingPosition } from './behaviors/floating.svelte.js'

  let {
    text = '',
    side = 'top',
    align = 'center',
    sideOffset = 6,
    delayDuration = 250,
    children = undefined,
    class: className = '',
  } = $props()

  let open = $state(false)
  let triggerEl = null
  let contentEl = null
  let timer = null
  let pos = $state({ x: 0, y: 0, side: 'top', align: 'center' })

  function scheduleOpen() {
    clearTimeout(timer)
    timer = setTimeout(() => {
      open = true
    }, delayDuration)
  }

  function close() {
    clearTimeout(timer)
    open = false
  }

  function attachTrigger(node) {
    triggerEl = node
    return () => {
      clearTimeout(timer)
      if (triggerEl === node) triggerEl = null
    }
  }

  function attachTooltip(node) {
    contentEl = node
    const offFloat = bindFloatingPosition(
      () => triggerEl,
      () => contentEl,
      () => ({ side, align, sideOffset }),
      (next) => {
        pos = next
      },
    )
    const unsubEsc = onWindowKeyDown((ev) => {
      if (ev.key === 'Escape') close()
    })
    return () => {
      offFloat()
      unsubEsc()
      if (contentEl === node) contentEl = null
    }
  }
</script>

<box
  {@attach attachTrigger}
  class="flex items-center"
  onpointerenter={scheduleOpen}
  onpointerleave={close}
  onfocus={scheduleOpen}
  onblur={close}>
  {#if children}
    {@render children()}
  {/if}
</box>

{#if open}
  <portal>
    <box
      {@attach attachTooltip}
      role="tooltip"
      data-state="delayed-open"
      data-side={pos.side}
      x={pos.x}
      y={pos.y}
      class={[
        'absolute px-2.5 py-1 rounded-md bg-zinc-950 border border-zinc-700 shadow-lg pointer-events-none',
        className,
      ]}>
      <text class="text-zinc-100 text-xs">{text}</text>
    </box>
  </portal>
{/if}
