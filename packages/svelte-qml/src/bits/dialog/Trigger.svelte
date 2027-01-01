<script>
  import { focus } from '#platform'
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { dialogContext } from './dialog.svelte.js'

  let { ref = $bindable(null), id = uniqueId('dialog-trigger'), disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const root = dialogContext.get()

  function attach(node) {
    root.trigger = node
    return () => {
      if (root.trigger === node) root.trigger = null
    }
  }

  let own = $derived(
    mergeProps(
      {
        id,
        type: 'button',
        'aria-haspopup': 'dialog',
        'aria-expanded': root.open,
        'aria-controls': root.open ? root.id : undefined,
        'data-state': root.state,
        'data-disabled': flag(disabled),
        [`data-${root.name}-trigger`]: '',
        disabled,
        onclick: () => {
          if (disabled) return
          // Safari doesn't, and it is where the focus goes afterwards.
          if (root.trigger) focus(root.trigger, { preventScroll: true })
          root.setOpen(true)
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} told={{ open: root.open }} {child} {children} />
