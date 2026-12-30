<script>
  import Part from '../Part.svelte'
  import { RovingFocus } from '../behaviors/roving-focus.svelte.js'
  import { paginationContext } from './context.js'
  import { getPageItems, pageCount, pageRange } from './pages.js'

  let {
    ref = $bindable(null),
    count,
    perPage = 1,
    page = $bindable(1),
    siblingCount = 1,
    loop = false,
    orientation = 'horizontal',
    onPageChange = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  let totalPages = $derived(pageCount(count, perPage))
  let pages = $derived(getPageItems({ page, totalPages, siblingCount }))
  let range = $derived(pageRange(count, perPage, page))

  // Tab stops at each button, as in Bits UI. The arrow keys go between them too.
  const roving = new RovingFocus({ typeahead: false, orientation: () => orientation, loop: () => loop })

  function setPage(next) {
    const clamped = Math.max(1, Math.min(totalPages, next))
    if (clamped === page) return
    page = clamped
    onPageChange?.(page)
  }

  paginationContext.set({
    roving,
    setPage,
    canStep: (by) => page + by >= 1 && page + by <= totalPages,
    get page() {
      return page
    },
  })

  let told = $derived({ pages, range, currentPage: page })
  let own = $derived({
    'data-orientation': orientation,
    'data-pagination-root': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {told} {child} {children} />
