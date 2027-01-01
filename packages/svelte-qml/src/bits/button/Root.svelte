<script>
  // With `href` it opens a page, in the system's browser when the app is a window.
  import { openUrl } from '#platform'
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'

  let {
    ref = $bindable(null),
    href = undefined,
    type = 'button',
    disabled = false,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  let own = $derived(
    mergeProps(
      {
        type,
        role: href ? 'link' : undefined,
        disabled,
        'data-disabled': flag(disabled),
        'data-button-root': '',
        onclick: href ? () => !disabled && openUrl(href) : undefined,
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {child} {children} />
