<script>
  // Two date fields and a calendar in a popover, with one value between them.
  import { startingDate } from '../calendar/dates.js'
  import DateRangeField from '../date-range-field/Root.svelte'
  import { pickerContext } from '../date-picker/context.js'
  import Popover from '../popover/Root.svelte'

  let {
    ref = $bindable(null),
    open = $bindable(false),
    onOpenChange = undefined,
    onOpenChangeComplete = undefined,
    value = $bindable(),
    onValueChange = undefined,
    onStartValueChange = undefined,
    onEndValueChange = undefined,
    placeholder = $bindable(),
    onPlaceholderChange = undefined,
    closeOnRangeSelect = true,
    minValue = undefined,
    maxValue = undefined,
    disabled = false,
    readonly = false,
    locale = undefined,
    validate = undefined,
    onInvalid = undefined,
    granularity = undefined,
    readonlySegments = [],
    hourCycle = undefined,
    hideTimeZone = false,
    errorMessageId = undefined,
    isDateDisabled = () => false,
    isDateUnavailable = () => false,
    calendarLabel = 'Event',
    disableDaysOutsideMonth = true,
    preventDeselect = false,
    pagedNavigation = false,
    weekStartsOn = undefined,
    weekdayFormat = 'narrow',
    fixedWeeks = false,
    numberOfMonths = 1,
    monthFormat = 'long',
    yearFormat = 'numeric',
    minDays = undefined,
    maxDays = undefined,
    excludeDisabled = false,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  // svelte-ignore state_referenced_locally
  const first = startingDate({ value: value?.start, minValue, maxValue, granularity })
  if (placeholder === undefined) placeholder = first
  if (value === undefined) value = { start: undefined, end: undefined }

  const setValue = (next) => {
    if (value?.start !== next?.start) onStartValueChange?.(next?.start)
    if (value?.end !== next?.end) onEndValueChange?.(next?.end)
    value = next
    onValueChange?.(next)
  }
  const setPlaceholder = (next) => {
    placeholder = next
    onPlaceholderChange?.(next)
  }
  const setOpen = (next) => {
    open = next
    onOpenChange?.(next)
  }

  pickerContext.set({
    calendar: null,
    props: {
      get value() { return value },
      set value(next) { setValue(next) },
      get placeholder() { return placeholder ?? first },
      set placeholder(next) { setPlaceholder(next) },
      get minValue() { return minValue },
      get maxValue() { return maxValue },
      get disabled() { return disabled },
      get readonly() { return readonly },
      get locale() { return locale },
      get isDateDisabled() { return isDateDisabled },
      get isDateUnavailable() { return isDateUnavailable },
      get calendarLabel() { return calendarLabel },
      get disableDaysOutsideMonth() { return disableDaysOutsideMonth },
      get preventDeselect() { return preventDeselect },
      get pagedNavigation() { return pagedNavigation },
      get weekStartsOn() { return weekStartsOn },
      get weekdayFormat() { return weekdayFormat },
      get fixedWeeks() { return fixedWeeks },
      get numberOfMonths() { return numberOfMonths },
      get monthFormat() { return monthFormat },
      get yearFormat() { return yearFormat },
      get minDays() { return minDays },
      get maxDays() { return maxDays },
      get excludeDisabled() { return excludeDisabled },
    },
    /** A range was chosen in the calendar. */
    chosen() {
      if (closeOnRangeSelect) setOpen(false)
    },
  })
</script>

<Popover bind:open={() => open, setOpen} {onOpenChangeComplete}>
  <DateRangeField
    bind:ref
    bind:value={() => value, setValue}
    bind:placeholder={() => placeholder ?? first, setPlaceholder}
    {minValue}
    {maxValue}
    {disabled}
    {readonly}
    {locale}
    {validate}
    {onInvalid}
    {granularity}
    {readonlySegments}
    {hourCycle}
    {hideTimeZone}
    {errorMessageId}
    {child}
    {children}
    {...rest} />
</Popover>
