<script>
  import { releasePointerCapture, setPointerCapture } from '#platform'
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { cn } from '../cn.js'
  import { resizableContext } from './context.js'

  let { ref = $bindable(null), withHandle = false, step = 5, class: className = '', ...rest } = $props()

  const group = resizableContext.get()
  const reg = group.registerHandle()
  $effect(() => () => reg.remove())

  let handleEl = null
  let dragging = $state(false)
  let lastCoord = 0

  let isHoriz = $derived(group.direction === 'horizontal')
  let bounds = $derived(group.pairBounds(reg.index()))

  const bindRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  function attachHandle(node) {
    handleEl = node
    const stopRef = bindRef(node)
    return () => {
      if (handleEl === node) handleEl = null
      stopRef?.()
    }
  }

  function handlePointerDown(ev) {
    dragging = true
    lastCoord = isHoriz ? ev.clientX : ev.clientY
    setPointerCapture(handleEl, ev.pointerId)
  }

  function handlePointerMove(ev) {
    if (!dragging || group.usableDim <= 0) return
    const nextCoord = isHoriz ? ev.clientX : ev.clientY
    const deltaPx = nextCoord - lastCoord
    if (deltaPx === 0) return
    lastCoord = nextCoord
    group.resize(reg.index(), (deltaPx / group.usableDim) * 100)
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
      group.resize(reg.index(), -step)
    } else if (ev.key === inc) {
      ev.preventDefault()
      group.resize(reg.index(), step)
    }
  }
</script>

<box
  {@attach attachHandle}
  role="separator"
  aria-label="Resize panes"
  aria-orientation={group.direction}
  aria-valuemin={bounds.min}
  aria-valuemax={bounds.max}
  aria-valuenow={bounds.value}
  data-orientation={group.direction}
  data-dragging={dragging ? '' : undefined}
  tabindex={0}
  {...rest}
  class={cn(
    'group flex items-center justify-center shrink-0 bg-transparent transition-colors duration-100',
    isHoriz ? 'w-2 h-full cursor-col-resize' : 'h-2 w-full cursor-row-resize',
    className,
  )}
  onpointerdown={handlePointerDown}
  onpointermove={handlePointerMove}
  onpointerup={handlePointerUp}
  onkeydown={handleKeyDown}>
  {#if withHandle}
    <box class="flex items-center justify-center w-3 h-4 rounded-sm border border-border bg-background">
      <icon name="grip-vertical" class="size-2.5 text-muted-foreground" />
    </box>
  {:else}
    <box class={[isHoriz ? 'w-0.5 h-5' : 'h-0.5 w-5', 'rounded-full bg-transparent group-hover:bg-muted-foreground/60 group-data-[dragging]:bg-primary']} />
  {/if}
</box>

