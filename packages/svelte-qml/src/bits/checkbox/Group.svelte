<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { checkboxGroupContext } from './context.js'

  let {
    ref = $bindable(null),
    value = $bindable([]),
    disabled = false,
    readonly = false,
    required = false,
    onValueChange = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  let labelId = $state(undefined)

  checkboxGroupContext.set({
    get disabled() {
      return disabled
    },
    get readonly() {
      return readonly
    },
    get required() {
      return required
    },
    has: (item) => value.includes(item),
    set(item, on) {
      if (value.includes(item) === on) return
      value = on ? [...value, item] : value.filter((other) => other !== item)
      onValueChange?.(value)
    },
    setLabelId: (id) => (labelId = id),
  })

  let own = $derived({
    role: 'group',
    'aria-labelledby': labelId,
    'data-disabled': flag(disabled),
    'data-readonly': flag(readonly),
    'data-checkbox-group': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
