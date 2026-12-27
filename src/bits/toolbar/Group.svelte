<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { toolbarContext, toolbarGroupContext } from './context.js'

  let {
    ref = $bindable(null),
    type,
    value = $bindable(),
    disabled = false,
    onValueChange = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  // svelte-ignore state_referenced_locally
  if (value === undefined) value = type === 'multiple' ? [] : ''

  const toolbar = toolbarContext.get()
  const isOn = (item) => (type === 'multiple' ? value.includes(item) : value === item)

  toolbarGroupContext.set({
    get type() {
      return type
    },
    get disabled() {
      return disabled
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
    'data-orientation': toolbar.orientation,
    'data-disabled': flag(disabled),
    'data-toolbar-group': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
