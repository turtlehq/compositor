<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { RovingFocus } from '../behaviors/roving-focus.svelte.js'
  import { radioGroupContext } from './context.js'

  let {
    ref = $bindable(null),
    value = $bindable(''),
    disabled = false,
    readonly = false,
    required = false,
    loop = false,
    orientation = 'vertical',
    onValueChange = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  function select(item) {
    if (disabled || readonly || value === item) return
    value = item
    onValueChange?.(item)
  }

  // Both pairs of arrows move in a radio group, and moving selects.
  const roving = new RovingFocus({ typeahead: false, orientation: 'both', loop: () => loop, onActivate: select })
  $effect(() => {
    if (value) roving.activeId = value
  })

  radioGroupContext.set({
    roving,
    select,
    get value() {
      return value
    },
    get disabled() {
      return disabled
    },
    get readonly() {
      return readonly
    },
    get orientation() {
      return orientation
    },
  })

  let own = $derived({
    role: 'radiogroup',
    'aria-required': required ? true : undefined,
    'aria-disabled': disabled ? true : undefined,
    'aria-readonly': readonly ? true : undefined,
    'aria-orientation': orientation,
    'data-orientation': orientation,
    'data-disabled': flag(disabled),
    'data-readonly': flag(readonly),
    'data-radio-group-root': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
