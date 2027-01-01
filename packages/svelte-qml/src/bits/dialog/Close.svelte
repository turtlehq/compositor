<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { dialogContext } from './dialog.svelte.js'

  let { ref = $bindable(null), /** Alert dialog's Cancel is one too. */ part = 'close', disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const root = dialogContext.get()
  let own = $derived(
    mergeProps(
      {
        type: 'button',
        'data-state': root.state,
        'data-disabled': flag(disabled),
        [`data-${root.name}-${part}`]: '',
        disabled,
        onclick: () => {
          if (!disabled) root.close()
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {child} {children} />
