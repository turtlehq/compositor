<script>
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { listboxContext } from '../listbox/listbox.svelte.js'

  let { ref = $bindable(null), id = uniqueId('select-trigger'), disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const list = listboxContext.get()
  const { popup } = list
  let isDisabled = $derived(Boolean(disabled || list.props.disabled))

  function attach(node) {
    popup.trigger = list.owner = node
    return () => {
      if (list.owner === node) popup.trigger = list.owner = null
    }
  }

  let own = $derived(
    mergeProps(
      {
        id,
        type: 'button',
        role: 'combobox',
        'aria-haspopup': 'listbox',
        'aria-expanded': popup.open,
        'aria-controls': popup.open ? popup.id : undefined,
        'aria-activedescendant': list.activeId ?? undefined,
        'aria-required': list.props.required ? true : undefined,
        'data-state': popup.state,
        'data-placeholder': flag(list.values.length === 0),
        'data-disabled': flag(isDisabled),
        'data-select-trigger': '',
        disabled: isDisabled,
        onclick: () => {
          if (!isDisabled) list.toggle()
        },
        onkeydown: (event) => {
          if (!isDisabled) list.onKeyDown(event)
        },
        // Firefox clicks a button when Space is let go, even if its press was handled.
        onkeyup: (event) => {
          if (event.key === ' ') event.preventDefault()
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} told={{ open: popup.open }} {child} {children} />
