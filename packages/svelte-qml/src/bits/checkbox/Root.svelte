<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { checkboxGroupContext } from './context.js'

  let {
    ref = $bindable(null),
    checked = $bindable(false),
    indeterminate = $bindable(false),
    value = undefined,
    disabled = false,
    readonly = false,
    required = false,
    onCheckedChange = undefined,
    onIndeterminateChange = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const group = checkboxGroupContext.find()

  let isChecked = $derived(group ? group.has(value) : checked)
  let isDisabled = $derived(Boolean(disabled || group?.disabled))
  let isReadonly = $derived(Boolean(readonly || group?.readonly))
  let state = $derived(indeterminate ? 'indeterminate' : isChecked ? 'checked' : 'unchecked')

  // In a group, `bind:checked` follows the group's value.
  $effect(() => {
    if (group) checked = isChecked
  })

  function toggle() {
    if (isDisabled || isReadonly) return
    const next = indeterminate || !isChecked
    if (indeterminate) {
      indeterminate = false
      onIndeterminateChange?.(false)
    }
    group?.set(value, next)
    checked = next
    onCheckedChange?.(next)
  }

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        role: 'checkbox',
        'aria-checked': indeterminate ? 'mixed' : isChecked,
        'aria-required': required || group?.required ? true : undefined,
        'aria-readonly': isReadonly ? true : undefined,
        'data-state': state,
        'data-disabled': flag(isDisabled),
        'data-readonly': flag(isReadonly),
        'data-checkbox-root': '',
        tabindex: isDisabled ? -1 : 0,
        disabled: isDisabled,
        onclick: toggle,
        // Space checks a box, Enter does not.
        onkeydown: (event) => {
          if (event.key === 'Enter') event.preventDefault()
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} told={{ checked: isChecked, indeterminate }} {child} {children} />
