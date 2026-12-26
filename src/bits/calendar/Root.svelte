<script>
  import { setCalendarContext } from './context.svelte.js'
  import { buildMonthGrid, defaultPlaceholderMonth, cellPlain } from './date-math.js'
  import { cellKey, moveFocusInGrid } from './calendar-move-focus.js'
  import { focus } from '#platform'

  let {
    value = $bindable(null),
    placeholder = $bindable(defaultPlaceholderMonth()),
    weekStartsOn = 0,
    isDateUnavailable = undefined,
    onValueChange = undefined,
    onPlaceholderChange = undefined,
    children = undefined,
  } = $props()

  /** @type {Map<string, () => HTMLElement | null>} */
  const cellFocus = new Map()
  let focusedCellKey = $state(/** @type {string | null} */ (null))

  $effect(() => {
    placeholder
    focusedCellKey = null
  })

  function setValue(next) {
    value = next
    onValueChange?.(next)
  }

  function setPlaceholder(next) {
    placeholder = next
    onPlaceholderChange?.(next)
  }

  function registerCellFocus(date, getNode) {
    const key = cellKey(date)
    cellFocus.set(key, getNode)
    const unavailable = isDateUnavailable?.(date) ?? false
    if (focusedCellKey === null && !unavailable) focusedCellKey = key
    return () => {
      if (cellFocus.get(key) === getNode) cellFocus.delete(key)
    }
  }

  function isCellFocused(date) {
    return cellKey(date) === focusedCellKey
  }

  function focusCell(date) {
    focusedCellKey = cellKey(date)
    const getNode = cellFocus.get(focusedCellKey)
    const node = getNode?.()
    if (node) focus(node)
  }

  function handleCellKeyDown(ev, date) {
    const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
    if (!arrows.includes(ev.key)) return
    ev.preventDefault()
    const grid = buildMonthGrid({ year: placeholder.year, month: placeholder.month }, weekStartsOn)
    const next = moveFocusInGrid(grid, cellPlain(date), /** @type {any} */ (ev.key), isDateUnavailable)
    focusCell(next)
  }

  setCalendarContext({
    get value() {
      return value
    },
    setValue,
    get placeholder() {
      return placeholder
    },
    setPlaceholder,
    get weekStartsOn() {
      return weekStartsOn
    },
    get isDateUnavailable() {
      return isDateUnavailable
    },
    registerCellFocus,
    handleCellKeyDown,
    isCellFocused,
  })
</script>

{@render children?.()}
