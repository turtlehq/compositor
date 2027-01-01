<script>
  import { calendarContext, CalendarState, Days } from './calendar.svelte.js'
  import Frame from './Frame.svelte'
  import { startingDate } from './dates.js'

  let {
    ref = $bindable(null),
    value = $bindable(),
    onValueChange = undefined,
    placeholder = $bindable(),
    onPlaceholderChange = undefined,
    type = 'single',
    weekdayFormat = 'narrow',
    weekStartsOn = undefined,
    pagedNavigation = false,
    isDateDisabled = () => false,
    isDateUnavailable = () => false,
    fixedWeeks = false,
    numberOfMonths = 1,
    locale = undefined,
    calendarLabel = 'Event',
    disabled = false,
    readonly = false,
    minValue = undefined,
    maxValue = undefined,
    preventDeselect = false,
    disableDaysOutsideMonth = true,
    initialFocus = false,
    maxDays = undefined,
    monthFormat = 'long',
    yearFormat = 'numeric',
    /** For a picker: a day was chosen, not taken away. */
    onDateSelect = undefined,
    /** For a picker: is given what there is to ask, such as `focusDay()`. */
    onReady = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  // svelte-ignore state_referenced_locally
  const first = startingDate({ value, minValue, maxValue })
  if (placeholder === undefined) placeholder = first

  const root = new CalendarState({
    get value() { return value },
    set value(next) { value = next; onValueChange?.(next) },
    get placeholder() { return placeholder ?? first },
    set placeholder(next) { placeholder = next; onPlaceholderChange?.(next) },
    get type() { return type },
    get weekdayFormat() { return weekdayFormat },
    get weekStartsOn() { return weekStartsOn },
    get pagedNavigation() { return pagedNavigation },
    get isDateDisabled() { return isDateDisabled },
    get isDateUnavailable() { return isDateUnavailable },
    get fixedWeeks() { return fixedWeeks },
    get numberOfMonths() { return numberOfMonths },
    get locale() { return locale },
    get calendarLabel() { return calendarLabel },
    get disabled() { return disabled },
    get readonly() { return readonly },
    get minValue() { return minValue },
    get maxValue() { return maxValue },
    get preventDeselect() { return preventDeselect },
    get disableDaysOutsideMonth() { return disableDaysOutsideMonth },
    get maxDays() { return maxDays },
    get monthFormat() { return monthFormat },
    get yearFormat() { return yearFormat },
    get onDateSelect() { return onDateSelect },
  }, 'calendar', Days)
  calendarContext.set(root)
  // svelte-ignore state_referenced_locally
  onReady?.(root)
</script>

<Frame bind:ref {root} {initialFocus} {child} {children} {...rest} />
