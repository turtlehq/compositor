<script>
  import { Popup, popupContext } from '../popup/popup.svelte.js'
  import { Listbox, listboxContext } from './listbox.svelte.js'

  let {
    name,
    typing = false,
    type = 'single',
    value = $bindable(),
    onValueChange = undefined,
    open = $bindable(false),
    onOpenChange = undefined,
    onOpenChangeComplete = undefined,
    inputValue = $bindable(''),
    disabled = false,
    required = false,
    loop = false,
    allowDeselect = false,
    items = [],
    children = undefined,
  } = $props()

  // svelte-ignore state_referenced_locally
  if (value === undefined) value = type === 'multiple' ? [] : ''

  // svelte-ignore state_referenced_locally
  const popup = new Popup({
    name,
    open: () => open,
    setOpen: (next) => {
      if (open === next) return
      open = next
      onOpenChange?.(next)
    },
    onComplete: (now) => onOpenChangeComplete?.(now),
  })
  popupContext.set(popup)

  // svelte-ignore state_referenced_locally
  const list = new Listbox({
    popup,
    typing,
    props: {
      get type() {
        return type
      },
      get value() {
        return value
      },
      get items() {
        return items
      },
      get disabled() {
        return disabled
      },
      get required() {
        return required
      },
      get allowDeselect() {
        return allowDeselect
      },
      get inputValue() {
        return inputValue
      },
    },
    setValue: (next) => {
      value = next
      onValueChange?.(next)
    },
    setInput: typing ? (text) => (inputValue = text) : undefined,
  })
  listboxContext.set(list)
  $effect(() => {
    list.rootLoop = loop
    list.loop = loop
  })
</script>

{@render children?.()}
