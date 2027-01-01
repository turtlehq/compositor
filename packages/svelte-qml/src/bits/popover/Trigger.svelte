<script>
  import { focus } from '#platform'
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { popoverContext } from './popover.svelte.js'

  let {
    ref = $bindable(null),
    id = uniqueId('popover-trigger'),
    disabled = false,
    openOnHover = false,
    openDelay = 700,
    closeDelay = 300,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const root = popoverContext.get()
  const { popup } = root
  let hovers = $derived(openOnHover && !disabled)

  function attach(node) {
    popup.trigger = node
    return () => {
      if (popup.trigger === node) popup.trigger = null
    }
  }
  $effect(() => {
    root.closeDelay = closeDelay
  })

  let own = $derived(
    mergeProps(
      {
        id,
        type: 'button',
        'aria-haspopup': 'dialog',
        'aria-expanded': popup.open,
        'aria-controls': popup.open ? popup.id : undefined,
        'data-state': popup.state,
        'data-disabled': flag(disabled),
        'data-popover-trigger': '',
        disabled,
        onclick: () => {
          if (disabled) return
          // Safari doesn't, nor does Qt, and it is where the focus goes afterwards.
          if (popup.trigger) focus(popup.trigger, { preventScroll: true })
          root.toggle()
        },
        onpointerenter: (event) => {
          if (hovers && event.pointerType !== 'touch') root.enter(openDelay)
        },
        onpointerleave: () => {
          if (hovers) root.leave()
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} told={{ open: popup.open }} {child} {children} />
