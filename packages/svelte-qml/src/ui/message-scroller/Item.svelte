<script>
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { messageScrollerContext } from './context.js'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    messageId = '',
    scrollAnchor = false,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  const scroller = messageScrollerContext.get()
  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  $effect(() => {
    if (!scrollAnchor || !ref) return
    queueMicrotask(() => scroller.scrollToItem(ref))
  })
</script>

<box
  {@attach attachRef}
  data-slot="message-scroller-item"
  data-message-id={messageId || undefined}
  class={cn('flex w-full min-w-0 flex-col', className)}
  {...rest}>
  {@render children?.()}
</box>