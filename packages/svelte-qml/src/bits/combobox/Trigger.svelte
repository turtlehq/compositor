<script>
  // A button that opens the list. The text field keeps the focus.
  import { keepFocus } from '#platform'
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { listboxContext } from '../listbox/listbox.svelte.js'

  let { ref = $bindable(null), disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const list = listboxContext.get()
  const { popup } = list
  let isDisabled = $derived(Boolean(disabled || list.props.disabled))

  function attach(node) {
    list.button = node
    const off = keepFocus(node)
    return () => {
      off?.()
      if (list.button === node) list.button = null
    }
  }

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        'aria-haspopup': 'listbox',
        'aria-expanded': popup.open,
        'data-state': popup.state,
        'data-disabled': flag(isDisabled),
        'data-combobox-trigger': '',
        disabled: isDisabled,
        onclick: () => {
          if (!isDisabled) list.toggle()
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} told={{ open: popup.open }} {child} {children} />
