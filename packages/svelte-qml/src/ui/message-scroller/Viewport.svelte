<script>
  import { onScroll } from '#platform'
  import { bindRefAttach, composeAttach } from '../../bits/bind-ref.js'
  import { messageScrollerContext } from './context.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()

  const scroller = messageScrollerContext.get()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  function attachViewport(node) {
    scroller.setViewport(node)
    const offScroll = onScroll(node, () => scroller.markUserScrolled())
    return () => {
      offScroll?.()
      scroller.setViewport(null)
    }
  }

  const attachAll = composeAttach(attachRef, attachViewport)
</script>

<scroll
  {@attach attachAll}
  data-slot="message-scroller-viewport"
  class={cn('flex min-h-0 flex-1 flex-col w-full overflow-y-auto', className)}
  {...rest}>
  {@render children?.()}
</scroll>