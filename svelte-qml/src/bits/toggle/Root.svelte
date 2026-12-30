<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'

  let {
    ref = $bindable(null),
    pressed = $bindable(false),
    disabled = false,
    onPressedChange = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  function toggle() {
    if (disabled) return
    pressed = !pressed
    onPressedChange?.(pressed)
  }

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        'aria-pressed': pressed,
        'data-state': pressed ? 'on' : 'off',
        'data-disabled': flag(disabled),
        'data-toggle-root': '',
        tabindex: disabled ? -1 : 0,
        disabled,
        onclick: toggle,
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} told={{ pressed }} {child} {children} />
