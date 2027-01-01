<script>
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { cn } from '../cn.js'
  import { carouselContext } from './context.js'

  let { ref = $bindable(null), class: className = '', children = undefined, ...rest } = $props()

  const carousel = carouselContext.get()
  const remove = carousel.registerItem()
  $effect(() => () => remove())

  let isHoriz = $derived(carousel.orientation === 'horizontal')

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )
</script>

<box
  {@attach attachRef}
  role="group"
  aria-roledescription="slide"
  {...rest}
  class={cn('flex shrink-0', className)}
  width={isHoriz ? carousel.viewportDim : undefined}
  height={!isHoriz ? carousel.viewportDim : undefined}>
  {@render children?.()}
</box>

