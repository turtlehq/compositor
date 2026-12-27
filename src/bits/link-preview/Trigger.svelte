<script>
  import Part from '../Part.svelte'
  import { openUrl } from '#platform'
  import { mergeProps } from '../merge-props.js'
  import { linkPreviewContext } from './context.js'

  let { ref = $bindable(null), href = undefined, child = undefined, children = undefined, ...rest } = $props()

  const preview = linkPreviewContext.get()
  const { popup } = preview
  // A press brings the focus too, and is no wish to see the preview.
  let pressed = false
  let byFocus = false

  function attach(node) {
    popup.trigger = node
    return () => {
      if (popup.trigger === node) popup.trigger = null
    }
  }

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        role: 'link',
        'aria-haspopup': 'dialog',
        'aria-expanded': popup.open,
        'aria-controls': popup.open ? popup.id : undefined,
        'data-state': popup.state,
        'data-link-preview-trigger': '',
        onpointerenter: (event) => {
          if (event.pointerType !== 'touch') preview.enter()
        },
        onpointerleave: () => {
          pressed = false
          if (!byFocus) preview.leave()
        },
        onpointerdown: () => (pressed = true),
        onpointerup: () => (pressed = false),
        onfocus: () => {
          if (pressed) return
          byFocus = true
          preview.enter()
        },
        onblur: () => {
          byFocus = false
          preview.leave()
        },
        onclick: href ? () => openUrl(href) : undefined,
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} told={{ open: popup.open }} {child} {children} />
