<script>
  import Button from '../Button.svelte'
  import { cn } from '../cn.js'
  import { carouselContext } from './context.js'

  let { ref = $bindable(null), variant = 'outline', size = 'icon', class: className = '', ...rest } = $props()

  const carousel = carouselContext.get()
  let isHoriz = $derived(carousel.orientation === 'horizontal')
</script>

<Button
  bind:ref
  {variant}
  {size}
  aria-label="Previous slide"
  disabled={!carousel.canScrollPrev}
  onclick={() => carousel.scrollPrev()}
  {...rest}
  class={cn('size-8 rounded-full', className)}>
  <icon name={isHoriz ? 'arrow-left' : 'arrow-up'} class="size-4" />
</Button>

