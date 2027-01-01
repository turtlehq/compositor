<script>
  import Part from '../Part.svelte'
  import { calendarContext, cellContext, CellState } from './calendar.svelte.js'

  let {
    ref = $bindable(null),
    date,
    /** The month it is drawn in: a grid also has days of the ones beside it. */
    month,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const root = calendarContext.get()
  const cell = new CellState(root, {
    get date() { return date },
    get month() { return month },
  })
  cellContext.set(cell)

  let own = $derived({ role: 'gridcell', 'aria-selected': cell.selected, ...cell.attributes, [root.part('cell')]: '', ...rest })
</script>

<Part bind:ref props={own} told={cell.told} {child} {children} />
