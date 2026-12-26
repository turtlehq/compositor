<script>
  import { getRect, releasePointerCapture, setPointerCapture } from '#platform'
  import { onLayoutFlush } from '../layout.js'

  let {
    value = $bindable(50),
    min = 0,
    max = 100,
    step = 1,
    disabled = false,
    label = 'Slider',
    onValueChange = undefined,
    class: className = '',
  } = $props()

  let trackEl = null
  let dragging = $state(false)
  let trackW = $state(160)

  function clampStep(v) {
    const clamped = Math.max(min, Math.min(max, v))
    const snapped = Math.round((clamped - min) / step) * step + min
    return Math.max(min, Math.min(max, snapped))
  }

  let pct = $derived(max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0)
  let fillW = $derived(Math.round(pct * trackW))
  let thumbX = $derived(Math.max(0, Math.min(trackW - 14, Math.round(pct * (trackW - 14)))))

  function updateFromClientX(clientX) {
    if (!trackEl || disabled) return
    const r = getRect(trackEl)
    if (r.width <= 0) return
    trackW = r.width
    const ratio = Math.max(0, Math.min(1, (clientX - r.x) / r.width))
    const next = clampStep(min + ratio * (max - min))
    if (next !== value) {
      value = next
      onValueChange?.(next)
    }
  }

  function handlePointerDown(ev) {
    if (disabled) return
    dragging = true
    setPointerCapture(trackEl, ev.pointerId)
    updateFromClientX(ev.clientX)
  }

  function handlePointerMove(ev) {
    if (!dragging || disabled) return
    updateFromClientX(ev.clientX)
  }

  function handlePointerUp(ev) {
    if (!dragging) return
    dragging = false
    releasePointerCapture(trackEl, ev.pointerId)
  }

  function handleKeyDown(ev) {
    if (disabled) return
    let next = value
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') next = clampStep(value + step)
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') next = clampStep(value - step)
    else if (ev.key === 'Home') next = min
    else if (ev.key === 'End') next = max
    else return
    ev.preventDefault()
    if (next !== value) {
      value = next
      onValueChange?.(next)
    }
  }

  function measureTrack(node) {
    const r = getRect(node)
    if (r.width > 0) trackW = r.width
  }

  function bindTrack(node) {
    trackEl = node
    queueMicrotask(() => measureTrack(node))
    const offLayout = onLayoutFlush(() => measureTrack(node))
    return () => {
      offLayout()
      if (trackEl === node) trackEl = null
    }
  }
</script>

<box
  {@attach bindTrack}
  role="slider"
  aria-label={label}
  aria-valuemin={min}
  aria-valuemax={max}
  aria-valuenow={value}
  data-orientation="horizontal"
  data-disabled={disabled ? '' : undefined}
  tabindex={disabled ? -1 : 0}
  class={['relative flex items-center h-5 w-40 cursor-pointer', disabled && 'opacity-40', className]}
  onpointerdown={handlePointerDown}
  onpointermove={handlePointerMove}
  onpointerup={handlePointerUp}
  onkeydown={handleKeyDown}>
  <box class="relative w-full h-1.5 rounded-full bg-input overflow-hidden">
    <box class="h-full rounded-full bg-primary" width={fillW} />
  </box>
  <box
    class="absolute size-3.5 rounded-full bg-background border-2 border-primary shadow pointer-events-none"
    x={thumbX}
    y={3} />
</box>
