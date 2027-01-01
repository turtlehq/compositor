<script>
  // Two date fields: `<Input type="start">` and `<Input type="end">`.
  import { startingDate } from '../calendar/dates.js'
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { Fields, FieldState, fieldsContext, mistake, Segments, tellMistakes } from '../date-field/field.svelte.js'

  let {
    ref = $bindable(null),
    /** `{ start, end }`, each undefined until it is whole */
    value = $bindable(),
    onValueChange = undefined,
    onStartValueChange = undefined,
    onEndValueChange = undefined,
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
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  // svelte-ignore state_referenced_locally
  const first = startingDate({ value: value?.start, minValue, maxValue, granularity })
  if (placeholder === undefined) placeholder = first
  if (value === undefined) value = { start: undefined, end: undefined }

  let wrong = $derived(mistake({ validate, minValue, maxValue }, [value?.start, value?.end], value, false))

  const shared = {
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
  }
  const propsOf = (end) => Object.defineProperties({
    get value() { return value?.[end] },
    set value(next) {
      value = { start: value?.start, end: value?.end, [end]: next }
      if (end === 'start') onStartValueChange?.(next)
      else onEndValueChange?.(next)
      onValueChange?.(value)
    },
    get placeholder() { return placeholder ?? first },
    set placeholder(next) {
      // It goes by the start.
      if (end === 'end') return
      placeholder = next
      onPlaceholderChange?.(next)
    },
    get isInvalid() { return Boolean(wrong) },
  }, Object.getOwnPropertyDescriptors(shared))

  const segments = new Segments()
  const all = {
    start: new FieldState(propsOf('start'), false, segments),
    end: new FieldState(propsOf('end'), false, segments),
  }
  tellMistakes(() => wrong, { get onInvalid() { return onInvalid } })
  fieldsContext.set(new Fields('date-range-field', shared, all, segments))

  let own = $derived({ role: 'group', 'data-invalid': flag(wrong), 'data-date-range-field-root': '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
