<script>
  import { getRect, onMoved } from '#platform'
  import { cn } from '../cn.js'
  import { carouselContext } from './context.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()

  const carousel = carouselContext.get()
  let isHoriz = $derived(carousel.orientation === 'horizontal')
  let offset = $derived(Math.round(carousel.index * carousel.viewportDim))

  function attachViewport(node) {
    ref = node
    const measure = () => {
      const r = getRect(node)
      const dim = isHoriz ? r.width : r.height
      if (dim > 0) carousel.setViewportDim(dim)
    }
    queueMicrotask(measure)
    const offMoved = onMoved(node, measure)
    return () => {
      offMoved()
      if (ref === node) ref = null
    }
  }
</script>

<box {@attach attachViewport} {...rest} class={cn('relative overflow-hidden w-full', className)}>
  <box
    class={[
      'flex motion-safe:transition-transform motion-safe:duration-300',
      isHoriz ? 'flex-row' : 'flex-col',
      offset > 0 && (isHoriz ? `-translate-x-[${offset}px]` : `-translate-y-[${offset}px]`),
    ]}>
    {@render children?.()}
  </box>
</box>

