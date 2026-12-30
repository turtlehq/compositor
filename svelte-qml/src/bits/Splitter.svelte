<script>
  import { getRect, releasePointerCapture, setPointerCapture } from '#platform'
  import { onLayoutFlush } from '../layout.js'

  let {
    direction = 'horizontal',
    size = $bindable(50),
    minSize = 20,
    maxSize = 80,
    step = 5,
    first = undefined,
    second = undefined,
    class: className = '',
  } = $props()

  let groupEl = null
  let handleEl = null
  let dragging = $state(false)
  let containerDim = $state(480)

  let isHoriz = $derived(direction === 'horizontal')
  let firstPx = $derived(Math.round(((containerDim - 8) * Math.max(minSize, Math.min(maxSize, size))) / 100))

  function updateFromPointer(ev) {
    if (!groupEl) return
    const r = getRect(groupEl)
    const total = isHoriz ? r.width : r.height
    if (total <= 8) return
    containerDim = total
    const offset = isHoriz ? ev.clientX - r.x : ev.clientY - r.y
    const pct = (offset / total) * 100
    size = Math.round(Math.max(minSize, Math.min(maxSize, pct)))
  }

  function handlePointerDown(ev) {
    dragging = true
    setPointerCapture(handleEl, ev.pointerId)
    updateFromPointer(ev)
  }

  function handlePointerMove(ev) {
    if (!dragging) return
    updateFromPointer(ev)
  }

  function handlePointerUp(ev) {
    if (!dragging) return
    dragging = false
    releasePointerCapture(handleEl, ev.pointerId)
  }

  function handleKeyDown(ev) {
    const dec = isHoriz ? 'ArrowLeft' : 'ArrowUp'
    const inc = isHoriz ? 'ArrowRight' : 'ArrowDown'
    if (ev.key === dec) {
      ev.preventDefault()
      size = Math.max(minSize, size - step)
    } else if (ev.key === inc) {
      ev.preventDefault()
      size = Math.min(maxSize, size + step)
    }
  }

  function bindGroup(node) {
    groupEl = node
    const measureGroup = () => {
      const r = getRect(node)
      const dim = isHoriz ? r.width : r.height
      if (dim > 8) containerDim = dim
    }
    queueMicrotask(measureGroup)
    const offLayout = onLayoutFlush(measureGroup)
    return () => {
      offLayout()
      if (groupEl === node) groupEl = null
    }
  }

  function bindHandle(node) {
    handleEl = node
    return () => {
      if (handleEl === node) handleEl = null
    }
  }
</script>

<box
  {@attach bindGroup}
  data-orientation={direction}
  class={['flex overflow-hidden', isHoriz ? 'flex-row' : 'flex-col', className]}>
  <box
    class="flex overflow-hidden shrink-0"
    width={isHoriz ? firstPx : undefined}
    height={isHoriz ? undefined : firstPx}>
    {#if first}
      {@render first()}
    {/if}
  </box>

  <box
    {@attach bindHandle}
    role="separator"
    aria-label="Resize panes"
    aria-valuemin={minSize}
    aria-valuemax={maxSize}
    aria-valuenow={size}
    data-orientation={direction}
    data-dragging={dragging ? '' : undefined}
    tabindex={0}
    class={[
      'group flex items-center justify-center shrink-0 bg-transparent transition-colors duration-100',
      isHoriz ? 'w-2 h-full cursor-col-resize' : 'h-2 w-full cursor-row-resize',
    ]}
    onpointerdown={handlePointerDown}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerUp}
    onkeydown={handleKeyDown}>
    <box class={[isHoriz ? 'w-0.5 h-5' : 'h-0.5 w-5', 'rounded-full bg-transparent group-hover:bg-muted-foreground/60 group-data-[dragging]:bg-primary']} />
  </box>

  <box class="flex flex-1 overflow-hidden">
    {#if second}
      {@render second()}
    {/if}
  </box>
</box>
