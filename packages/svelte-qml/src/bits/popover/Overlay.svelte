<script>
  // Between the page and the panel. A press on it is one outside the panel.
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { popoverContext } from './popover.svelte.js'

  let { ref = $bindable(null), forceMount = false, child = undefined, children = undefined, ...rest } = $props()

  const { popup } = popoverContext.get()
  const { presence } = popup
  let own = $derived(
    mergeProps(
      {
        'data-state': popup.state,
        'data-starting-style': flag(presence.startingStyle),
        'data-ending-style': flag(presence.endingStyle),
        'data-popover-overlay': '',
        // In Qt only an element that listens keeps a click from what is behind it.
        onclick: () => {},
      },
      rest,
    ),
  )
</script>

{#if forceMount || presence.mounted}
  <Part bind:ref props={own} told={{ open: popup.open }} {child} {children} />
{/if}
