<script>
  // What every item of a menu does: it is marked under the pointer and by the arrow
  // keys, and chosen by a click, Enter or Space.
  import { textOf } from '#platform'
  import Part from '../Part.svelte'
  import { composeAttach } from '../bind-ref.js'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { askFirst } from '../popup/popup.svelte.js'

  let {
    ref = $bindable(null),
    menu,
    kind = 'item',
    id = uniqueId('menu-item'),
    own = {},
    attach = undefined,
    disabled = false,
    textValue = undefined,
    onSelect = undefined,
    closeOnSelect = true,
    /** What choosing it does, before `onSelect`. */
    choose = undefined,
    told = {},
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  let node = null
  // Reading a prop that came in a spread also depends on everything else in the spread.
  // These two only change when they do, or an item would register again when its submenu opens.
  let self = $derived(id)
  let roving = $derived(menu.roving)
  const register = (el) => roving.item(() => self, { disabled: () => disabled, label: () => textValue || textOf(node) })(el)
  const keep = (el) => {
    node = el
  }

  let props = $derived(
    mergeProps(
      {
        id,
        type: 'button',
        role: 'menuitem',
        'data-orientation': 'vertical',
        'data-highlighted': flag(menu.roving.activeId === id),
        'data-disabled': flag(disabled),
        'aria-disabled': disabled ? true : undefined,
        [`data-${menu.name}-${kind}`]: '',
        tabindex: -1,
        disabled,
        onpointermove: (event) => {
          if (!disabled) menu.point(id, node, event)
        },
        onpointerleave: () => menu.leave(id),
        onfocus: () => {
          if (menu.popup.open) menu.roving.activeId = id
        },
        onclick: () => {
          if (disabled || !menu.popup.open) return
          choose?.()
          if (askFirst(onSelect, { type: 'select', target: node }) && closeOnSelect) menu.root.popup.close()
        },
      },
      mergeProps(own, rest),
    ),
  )
</script>

<Part as="button" bind:ref {props} attach={composeAttach(register, keep, attach)} {told} {child} {children} />
