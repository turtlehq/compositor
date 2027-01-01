<script>
  // Between the page and the dialog. A press on it is one outside the dialog, unless the
  // dialog is in it.
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { dialogContext } from './dialog.svelte.js'

  let { ref = $bindable(null), forceMount = false, child = undefined, children = undefined, ...rest } = $props()

  const root = dialogContext.get()
  const { presence } = root
  let own = $derived(
    mergeProps(
      {
        'data-state': root.state,
        'data-starting-style': flag(presence.startingStyle),
        'data-ending-style': flag(presence.endingStyle),
        [`data-${root.name}-overlay`]: '',
        // In Qt only an element that listens keeps a click from what is behind it.
        onclick: () => {},
      },
      rest,
    ),
  )
</script>

{#if forceMount || presence.mounted}
  <Part bind:ref props={own} told={{ open: root.open }} {child} {children} />
{/if}
