<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { toggleGroupContext } from './context.js'

  let { ref = $bindable(null), value, disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const group = toggleGroupContext.get()
  let isDisabled = $derived(Boolean(disabled || group.disabled))
  let on = $derived(group.isOn(value))

  const attach = group.roving.item(() => value, { disabled: () => isDisabled })

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        // One of a set, or a button that stays down.
        role: group.type === 'single' ? 'radio' : undefined,
        'aria-checked': group.type === 'single' ? on : undefined,
        'aria-pressed': group.type === 'single' ? undefined : on,
        'data-state': on ? 'on' : 'off',
        'data-value': value,
        'data-orientation': group.orientation,
        'data-disabled': flag(isDisabled),
        'data-toggle-group-item': '',
        tabindex: isDisabled || (group.rovingFocus && group.roving.activeId !== value) ? -1 : 0,
        disabled: isDisabled,
        onclick: () => {
          if (isDisabled) return
          group.roving.activeId = value
          group.toggle(value)
        },
        onkeydown: (event) => {
          if (group.rovingFocus) group.roving.handleKeyDown(event)
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} told={{ pressed: on }} {child} {children} />
