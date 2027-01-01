<script>
  import { calendarContext, CalendarState, Range } from '../calendar/calendar.svelte.js'
  import Frame from '../calendar/Frame.svelte'
  import { startingDate } from '../calendar/dates.js'

  let {
    ref = $bindable(null),
    /** `{ start, end }`, each undefined until it is chosen */
    value = $bindable(),
    onValueChange = undefined,
    onStartValueChange = undefined,
    onEndValueChange = undefined,
    placeholder = $bindable(),
    onPlaceholderChange = undefined,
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
    minDays = undefined,
    maxDays = undefined,
    excludeDisabled = false,
    monthFormat = 'long',
    yearFormat = 'numeric',
    /** For a picker: both ends are chosen. */
    onRangeSelect = undefined,
    /** For a picker: is given what there is to ask, such as `focusDay()`. */
    onReady = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  // svelte-ignore state_referenced_locally
  const first = startingDate({ value: value?.start, minValue, maxValue })
  if (placeholder === undefined) placeholder = first
  if (value === undefined) value = { start: undefined, end: undefined }

  const root = new CalendarState({
    get value() { return value },
    set value(next) { value = next; onValueChange?.(next) },
    get placeholder() { return placeholder ?? first },
    set placeholder(next) { placeholder = next; onPlaceholderChange?.(next) },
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
    get minDays() { return minDays },
    get maxDays() { return maxDays },
    get excludeDisabled() { return excludeDisabled },
    get monthFormat() { return monthFormat },
    get yearFormat() { return yearFormat },
    get onStartValueChange() { return onStartValueChange },
    get onEndValueChange() { return onEndValueChange },
    get onRangeSelect() { return onRangeSelect },
  }, 'range-calendar', Range)
  calendarContext.set(root)
  // svelte-ignore state_referenced_locally
  onReady?.(root)
</script>

<Frame bind:ref {root} {child} {children} {...rest} />
