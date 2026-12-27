<script>
  import Part from '../Part.svelte'
  import { carouselContext } from './context.js'

  let {
    ref = $bindable(null),
    orientation = 'horizontal',
    opts = {},
    setApi = undefined,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let items = $state([])
  // svelte-ignore state_referenced_locally
  let index = $state(opts?.startIndex ?? 0)
  let viewportDim = $state(320)
  let nextId = 1

  let loop = $derived(Boolean(opts?.loop))
  let count = $derived(items.length)
  let canScrollPrev = $derived(loop ? count > 1 : index > 0)
  let canScrollNext = $derived(loop ? count > 1 : index < count - 1)

  function scrollTo(n) {
    if (count === 0) return
    if (loop) index = ((n % count) + count) % count
    else index = Math.max(0, Math.min(count - 1, n))
  }

  function scrollPrev() {
    if (!canScrollPrev) return
    scrollTo(index - 1)
  }

  function scrollNext() {
    if (!canScrollNext) return
    scrollTo(index + 1)
  }

  function registerItem() {
    const id = nextId++
    items = [...items, id]
    return () => {
      items = items.filter((x) => x !== id)
      if (index >= items.length && items.length > 0) index = items.length - 1
    }
  }

  function setViewportDim(dim) {
    if (dim > 0) viewportDim = dim
  }

  const api = {
    get selectedScrollSnap() {
      return index
    },
    get count() {
      return count
    },
    get canScrollPrev() {
      return canScrollPrev
    },
    get canScrollNext() {
      return canScrollNext
    },
    scrollTo,
    scrollPrev,
    scrollNext,
  }

  carouselContext.set({
    get orientation() {
      return orientation
    },
    get index() {
      return index
    },
    get viewportDim() {
      return viewportDim
    },
    get canScrollPrev() {
      return canScrollPrev
    },
    get canScrollNext() {
      return canScrollNext
    },
    registerItem,
    setViewportDim,
    scrollPrev,
    scrollNext,
    scrollTo,
  })

  $effect(() => {
    setApi?.(api)
  })

  function handleKeyDown(ev) {
    if (orientation === 'horizontal') {
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); scrollPrev() }
      else if (ev.key === 'ArrowRight') { ev.preventDefault(); scrollNext() }
    } else {
      if (ev.key === 'ArrowUp') { ev.preventDefault(); scrollPrev() }
      else if (ev.key === 'ArrowDown') { ev.preventDefault(); scrollNext() }
    }
  }
</script>

<Part
  bind:ref
  role="region"
  aria-roledescription="carousel"
  tabindex={0}
  onkeydown={handleKeyDown}
  base="relative flex flex-col"
  class={className}
  {...rest}>
  {@render children?.()}
</Part>

