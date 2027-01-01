<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { radioGroupContext } from './context.js'

  let { ref = $bindable(null), value, disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const group = radioGroupContext.get()
  let isDisabled = $derived(Boolean(disabled || group.disabled))
  let checked = $derived(group.value === value)

  const attach = group.roving.item(() => value, { disabled: () => isDisabled })

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        role: 'radio',
        'aria-checked': checked,
        'data-state': checked ? 'checked' : 'unchecked',
        'data-value': value,
        'data-orientation': group.orientation,
        'data-disabled': flag(isDisabled),
        'data-readonly': flag(group.readonly),
        'data-radio-group-item': '',
        tabindex: isDisabled || group.roving.activeId !== value ? -1 : 0,
        disabled: isDisabled,
        onclick: () => {
          if (isDisabled) return
          group.select(value)
        },
        onkeydown: (event) => {
          // Space selects a radio, Enter does not.
          if (event.key === 'Enter') event.preventDefault()
          else group.roving.handleKeyDown(event)
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} told={{ checked }} {child} {children} />
