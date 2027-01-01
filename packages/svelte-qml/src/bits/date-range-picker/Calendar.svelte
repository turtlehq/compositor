<script>
  import RangeCalendar from '../range-calendar/Root.svelte'
  import { pickerContext } from '../date-picker/context.js'

  let { ref = $bindable(null), ...rest } = $props()
  const picker = pickerContext.get()
  const given = picker.props
</script>

<RangeCalendar
  bind:ref
  bind:value={() => given.value, (next) => (given.value = next)}
  bind:placeholder={() => given.placeholder, (next) => (given.placeholder = next)}
  minValue={given.minValue}
  maxValue={given.maxValue}
  disabled={given.disabled}
  readonly={given.readonly}
  locale={given.locale}
  isDateDisabled={given.isDateDisabled}
  isDateUnavailable={given.isDateUnavailable}
  calendarLabel={given.calendarLabel}
  disableDaysOutsideMonth={given.disableDaysOutsideMonth}
  preventDeselect={given.preventDeselect}
  pagedNavigation={given.pagedNavigation}
  weekStartsOn={given.weekStartsOn}
  weekdayFormat={given.weekdayFormat}
  fixedWeeks={given.fixedWeeks}
  numberOfMonths={given.numberOfMonths}
  monthFormat={given.monthFormat}
  yearFormat={given.yearFormat}
  minDays={given.minDays}
  maxDays={given.maxDays}
  excludeDisabled={given.excludeDisabled}
  onRangeSelect={() => picker.chosen()}
  onReady={(calendar) => (picker.calendar = calendar)}
  {...rest} />
