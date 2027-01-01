<script>
  // The text field. The app shows the items that fit what `oninput` says.
  import { untrack } from 'svelte'
  import Input from '../input/Root.svelte'
  import { withAttachment } from '../bind-ref.js'
  import { createAttachmentKey } from 'svelte/attachments'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { listboxContext } from '../listbox/listbox.svelte.js'

  let {
    ref = $bindable(null),
    id = uniqueId('combobox-input'),
    defaultValue = undefined,
    clearOnDeselect = false,
    disabled = false,
    child = undefined,
    ...rest
  } = $props()

  const list = listboxContext.get()
  const { popup } = list
  const key = createAttachmentKey()
  let isDisabled = $derived(Boolean(disabled || list.props.disabled))

  untrack(() => {
    if (defaultValue && !list.props.inputValue) list.setInput(defaultValue)
  })

  function attach(node) {
    popup.trigger = list.owner = node
    return () => {
      if (list.owner === node) popup.trigger = list.owner = null
    }
  }

  let had = false
  $effect(() => {
    const has = list.values.length > 0
    if (had && !has && clearOnDeselect) untrack(() => list.setInput(''))
    had = has
  })

  let own = $derived(
    withAttachment(
      mergeProps(
        {
          id,
          role: 'combobox',
          'aria-autocomplete': 'list',
          'aria-expanded': popup.open,
          'aria-controls': popup.open ? popup.id : undefined,
          'aria-activedescendant': list.activeId ?? undefined,
          'aria-required': list.props.required ? true : undefined,
          'data-state': popup.state,
          'data-disabled': flag(isDisabled),
          'data-combobox-input': '',
          disabled: isDisabled,
          oninput: (event) => list.input(event.target.value),
          onkeydown: (event) => list.onKeyDown(event),
        },
        rest,
      ),
      key,
      attach,
    ),
  )
</script>

<Input bind:ref value={list.props.inputValue} {...own} {child} />
