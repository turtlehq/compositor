<script>
  // A date, with a time where `granularity` or the value has one, typed part by part. It draws nothing itself.
  import { startingDate } from '../calendar/dates.js'
  import { Fields, FieldState, fieldsContext, Segments, tellMistakes } from './field.svelte.js'

  let {
    value = $bindable(),
    onValueChange = undefined,
    placeholder = $bindable(),
    onPlaceholderChange = undefined,
    /** Gives a message where a value can't be. */
    validate = undefined,
    onInvalid = undefined,
    minValue = undefined,
    maxValue = undefined,
    disabled = false,
    readonly = false,
    readonlySegments = [],
    granularity = undefined,
    /** 12 or 24; as the language has it otherwise. */
    hourCycle = undefined,
    locale = undefined,
    hideTimeZone = false,
    errorMessageId = undefined,
    children = undefined,
  } = $props()

  // svelte-ignore state_referenced_locally
  const first = startingDate({ value, minValue, maxValue, granularity })
  if (placeholder === undefined) placeholder = first

  const given = {
    get value() { return value },
    set value(next) { value = next; onValueChange?.(next) },
    get placeholder() { return placeholder ?? first },
    set placeholder(next) { placeholder = next; onPlaceholderChange?.(next) },
    get granularity() { return granularity },
    get hourCycle() { return hourCycle },
    get locale() { return locale },
    get minValue() { return minValue },
    get maxValue() { return maxValue },
    get readonly() { return readonly },
    get readonlySegments() { return readonlySegments },
    get disabled() { return disabled },
    get hideTimeZone() { return hideTimeZone },
    get errorMessageId() { return errorMessageId },
    get validate() { return validate },
    get onInvalid() { return onInvalid },
  }
  const segments = new Segments()
  const field = new FieldState(given, false, segments)
  tellMistakes(() => field.wrong, given)
  fieldsContext.set(new Fields('date-field', given, { only: field }, segments))
</script>

{@render children?.()}
