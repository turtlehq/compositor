<script>
  import { focus, getFocusableDescendants } from '#platform'
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { navigationItemContext } from './navigation-menu.svelte.js'

  let { ref = $bindable(null), disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const item = navigationItemContext.get()
  const { nav } = item
  let hoveredAt = 0

  function attach(node) {
    item.trigger = node
    const off = nav.roving.item(() => item.value, { disabled: () => disabled })(node)
    return () => {
      off()
      if (item.trigger === node) item.trigger = null
    }
  }

  function onkeydown(event) {
    if (event.defaultPrevented) return
    const into = nav.orientation() === 'vertical' ? 'ArrowRight' : 'ArrowDown'
    if (item.open && (event.key === into || (event.key === 'Tab' && !event.shiftKey))) {
      const first = item.content && getFocusableDescendants(item.content)[0]
      if (first) {
        event.preventDefault()
        return focus(first)
      }
    }
    // Going back past it: the panel would stay open with nobody there.
    if (event.key === 'Tab') return nav.set(nav.parent ? nav.value : '')
    nav.roving.handleKeyDown(event)
  }

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        disabled,
        'aria-expanded': item.open,
        'aria-controls': item.open ? item.id : undefined,
        'data-state': item.open ? 'open' : 'closed',
        'data-value': item.value,
        'data-disabled': flag(disabled),
        'data-navigation-menu-trigger': '',
        onpointerenter: (event) => {
          if (disabled || !item.openOnHover || event.pointerType === 'touch') return
          nav.enter(item.value)
          hoveredAt = Date.now()
        },
        onpointerleave: (event) => {
          if (!disabled && item.openOnHover && event.pointerType !== 'touch') nav.leave()
        },
        onclick: () => {
          if (disabled) return
          if (!item.open) return nav.set(item.value)
          // It has only just opened, by the pointer that now presses.
          if (Date.now() - hoveredAt < nav.delay() + 300) return
          if (!nav.parent || !item.openOnHover) nav.set('')
        },
        onfocus: () => (nav.roving.activeId = item.value),
        onkeydown,
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} told={{ open: item.open }} {child} {children} />
