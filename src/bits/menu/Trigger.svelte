<script>
  // A button that opens a menu: by a click, Enter, Space or the down arrow.
  import Part from '../Part.svelte'
  import { composeAttach } from '../bind-ref.js'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'

  let {
    ref = $bindable(null),
    menu,
    toggle,
    id = uniqueId('menu-trigger'),
    disabled = false,
    attach = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  let popup = $derived(menu.popup)
  let byKey = false // whether the click to come is Enter or Space

  $effect(() => {
    menu.labelledBy = id
  })
  const keep = (node) => {
    popup.trigger = node
    return () => {
      if (popup.trigger === node) popup.trigger = null
    }
  }

  let props = $derived(
    mergeProps(
      {
        id,
        type: 'button',
        'aria-haspopup': 'menu',
        'aria-expanded': popup.open,
        'aria-controls': popup.open ? popup.id : undefined,
        'data-state': popup.state,
        'data-disabled': flag(disabled),
        [`data-${menu.name}-trigger`]: '',
        disabled,
        onpointerdown: () => (byKey = false),
        onkeydown: (event) => {
          if (disabled || event.defaultPrevented) return
          byKey = event.key === 'Enter' || event.key === ' '
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            menu.open(true)
          }
        },
        onclick: () => {
          if (disabled) return
          toggle(byKey)
          byKey = false
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref {props} attach={composeAttach(keep, attach)} told={{ open: popup.open }} {child} {children} />
