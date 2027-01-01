<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { switchContext } from './context.js'

  let {
    ref = $bindable(null),
    checked = $bindable(false),
    disabled = false,
    required = false,
    onCheckedChange = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  switchContext.set({
    get checked() {
      return checked
    },
  })

  function toggle() {
    if (disabled) return
    checked = !checked
    onCheckedChange?.(checked)
  }

  // Enter and Space click a button by themselves.
  let own = $derived(
    mergeProps(
      {
        type: 'button',
        role: 'switch',
        'aria-checked': checked,
        'aria-required': required ? true : undefined,
        'data-state': checked ? 'checked' : 'unchecked',
        'data-checked': flag(checked),
        'data-disabled': flag(disabled),
        'data-switch-root': '',
        tabindex: disabled ? -1 : 0,
        disabled,
        onclick: toggle,
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} told={{ checked }} {child} {children} />
