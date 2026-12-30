<script>
  // The button for the months before or after.
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { calendarContext } from './calendar.svelte.js'

  let { ref = $bindable(null), by, child = undefined, children = undefined, ...rest } = $props()

  const root = calendarContext.get()
  let disabled = $derived(by > 0 ? !root.canGoNext : !root.canGoBack)
  let own = $derived(
    mergeProps(
      {
        type: 'button',
        disabled,
        'aria-disabled': disabled,
        'data-disabled': flag(disabled),
        [root.part(by > 0 ? 'next-button' : 'prev-button')]: '',
        onclick: () => root.page(by),
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {child} {children} />
