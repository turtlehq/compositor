<script>
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { cn } from '../cn.js'
  import { resizableContext } from './context.js'

  let {
    ref = $bindable(null),
    defaultSize = undefined,
    minSize = 10,
    maxSize = 90,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  const group = resizableContext.get()
  // svelte-ignore state_referenced_locally
  const reg = group.registerPane({ defaultSize, minSize, maxSize })
  $effect(() => () => reg.remove())

  let isHoriz = $derived(group.direction === 'horizontal')
  let isLast = $derived(group.isLastPane(reg.id))
  let px = $derived(group.panePx(reg.id))

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )
</script>

<box
  {@attach attachRef}
  data-pane=""
  {...rest}
  class={cn('flex overflow-hidden', isLast ? 'flex-1 min-w-0 min-h-0' : 'shrink-0', className)}
  width={!isLast && isHoriz && px != null ? px : undefined}
  height={!isLast && !isHoriz && px != null ? px : undefined}>
  {@render children?.()}
</box>

