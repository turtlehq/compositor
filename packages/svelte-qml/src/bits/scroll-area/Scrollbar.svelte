<script>
  import { untrack } from 'svelte'
  import { onWheelOver, releasePointerCapture, setPointerCapture } from '#platform'
  import Part from '../Part.svelte'
  import { mergeProps } from '../merge-props.js'
  import { watchSize } from '../behaviors/watch-size.js'
  import { Bar, scrollAreaContext, scrollbarContext } from './scroll-area.svelte.js'

  let {
    ref = $bindable(null),
    orientation = 'vertical',
    /** Keeps it on the page, with data-state "hidden", for instance to fade it. */
    forceMount = false,
    child = undefined,
    children = undefined,
    class: className = '',
    ...rest
  } = $props()

  const area = scrollAreaContext.get()
  // svelte-ignore state_referenced_locally
  const vertical = orientation !== 'horizontal'
  const axis = vertical ? 'y' : 'x'
  const bar = new Bar(area, vertical)
  scrollbarContext.set(bar)
  $effect(() => {
    untrack(() => (area[axis] = bar))
    return () => {
      bar.destroy()
      if (area[axis] === bar) area[axis] = null
    }
  })

  function wheel(event) {
    const { at, content, view } = bar.metrics
    const to = at + (vertical ? event.deltaY : event.deltaX)
    bar.scrollTo(to)
    if (to > 0 && to < content - view) event.preventDefault()
  }

  function attach(node) {
    bar.node = node
    const off = watchSize(node, (size) => bar.measure(size))
    const offWheel = onWheelOver(node, wheel)
    return () => {
      off()
      offWheel()
      bar.release()
      bar.node = null
    }
  }

  const end = (event) => {
    if (bar.grab === null) return
    releasePointerCapture(bar.node, event.pointerId)
    bar.release()
  }

  // It ends where the corner starts, if there is one.
  let length = $derived.by(() => {
    const corner = area.hasCorner ? area.corner : null
    if (!corner) return null
    return vertical ? { height: area.metrics.viewH - corner.height } : { width: area.metrics.viewW - corner.width }
  })

  let own = $derived({
    ...mergeProps(
      {
        'data-orientation': orientation,
        'data-state': bar.visible ? 'visible' : 'hidden',
        'data-scroll-area-scrollbar': '',
        [`data-scroll-area-scrollbar-${axis}`]: '',
        onpointerenter: () => bar.hover(true),
        onpointerleave: () => bar.hover(false),
        onpointerdown: (event) => {
          if (event.button || !bar.press(event)) return
          setPointerCapture(bar.node, event.pointerId)
          event.preventDefault()
        },
        onpointermove: (event) => bar.drag(event),
        onpointerup: end,
        onpointercancel: end,
      },
      rest,
    ),
    ...length,
    class: ['absolute touch-none select-none', vertical ? 'right-0 top-0' : 'left-0 bottom-0', !length && (vertical ? 'h-full' : 'w-full'), className],
  })
</script>

{#if forceMount || bar.visible}
  <Part bind:ref props={own} {attach} {child} {children} />
{/if}
