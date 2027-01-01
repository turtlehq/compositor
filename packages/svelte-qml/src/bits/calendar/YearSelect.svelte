<script>
  // As MonthSelect, for the year.
  import Piece from './Piece.svelte'
  import { calendarContext } from './calendar.svelte.js'

  let { ref = $bindable(null), years = undefined, yearFormat = undefined, disabled = false, children = undefined, ...rest } = $props()

  const root = calendarContext.get()
  let how = $derived(yearFormat ?? root.props.yearFormat)
  let items = $derived((years ?? root.years).map((value) => ({ value, label: typeof how === 'function' ? how(value) : root.format.number(value) })))
  let told = $derived({
    items,
    selected: items.find((item) => item.value === root.props.placeholder.year),
    disabled: Boolean(disabled || root.props.disabled),
    select: (year) => root.moveTo(root.props.placeholder.set({ year })),
  })
</script>

{#snippet all()}{@render children?.(told)}{/snippet}

<Piece bind:ref part="year-select" {...rest} children={all} />
