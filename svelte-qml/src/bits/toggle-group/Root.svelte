<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { RovingFocus } from '../behaviors/roving-focus.svelte.js'
  import { toggleGroupContext } from './context.js'

  let {
    ref = $bindable(null),
    /** 'single' keeps one value, '' for none; 'multiple' a list. */
    type,
    value = $bindable(),
    disabled = false,
    loop = true,
    orientation = 'horizontal',
    rovingFocus = true,
    onValueChange = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  // svelte-ignore state_referenced_locally
  if (value === undefined) value = type === 'multiple' ? [] : ''

  const roving = new RovingFocus({ typeahead: false, orientation: () => orientation, loop: () => loop })
  const isOn = (item) => (type === 'multiple' ? value.includes(item) : value === item)

  toggleGroupContext.set({
    roving,
    get type() {
      return type
    },
    get disabled() {
      return disabled
    },
    get orientation() {
      return orientation
    },
    get rovingFocus() {
      return rovingFocus
    },
    isOn,
    toggle(item) {
      const on = isOn(item)
      if (type === 'multiple') value = on ? value.filter((other) => other !== item) : [...value, item]
      else value = on ? '' : item
      onValueChange?.(value)
    },
  })

  let own = $derived({
    role: 'group',
    'data-orientation': orientation,
    'data-disabled': flag(disabled),
    'data-toggle-group-root': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
