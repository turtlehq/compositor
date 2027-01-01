<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { RovingFocus } from '../behaviors/roving-focus.svelte.js'
  import { accordionContext } from './context.js'

  let {
    ref = $bindable(null),
    /** 'single' keeps one value, '' for none; 'multiple' a list. */
    type,
    value = $bindable(),
    disabled = false,
    loop = false,
    orientation = 'vertical',
    onValueChange = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  // svelte-ignore state_referenced_locally
  if (value === undefined) value = type === 'multiple' ? [] : ''

  const roving = new RovingFocus({ typeahead: false, orientation: () => orientation, loop: () => loop })
  const isOpen = (item) => (type === 'multiple' ? value.includes(item) : value === item)

  accordionContext.set({
    roving,
    get disabled() {
      return disabled
    },
    get orientation() {
      return orientation
    },
    isOpen,
    toggle(item) {
      const open = isOpen(item)
      if (type === 'multiple') value = open ? value.filter((other) => other !== item) : [...value, item]
      else value = open ? '' : item
      onValueChange?.(value)
    },
  })

  let own = $derived({
    'data-orientation': orientation,
    'data-disabled': flag(disabled),
    'data-accordion-root': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
