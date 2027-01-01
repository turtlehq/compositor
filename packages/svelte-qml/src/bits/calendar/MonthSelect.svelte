<script>
  // Bits UI draws a <select>, which Qt doesn't have. This hands over what one needs, for
  // instance for the Select component: `{ items, selected, select }`.
  import Piece from './Piece.svelte'
  import { calendarContext } from './calendar.svelte.js'

  let {
    ref = $bindable(null),
    months = Array.from({ length: 12 }, (_, i) => i + 1),
    monthFormat = undefined,
    disabled = false,
    children = undefined,
    ...rest
  } = $props()

  const root = calendarContext.get()
  let how = $derived(monthFormat ?? root.props.monthFormat)
  let items = $derived(months.map((value) => ({ value, label: typeof how === 'function' ? how(value) : root.format.month(value, how) })))
  let told = $derived({
    items,
    selected: items.find((item) => item.value === root.props.placeholder.month),
    disabled: Boolean(disabled || root.props.disabled),
    select: (month) => root.moveTo(root.props.placeholder.set({ month })),
  })
</script>

{#snippet all()}{@render children?.(told)}{/snippet}

<Piece bind:ref part="month-select" {...rest} children={all} />
