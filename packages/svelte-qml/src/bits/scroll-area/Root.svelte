<script>
  import Part from '../Part.svelte'
  import { mergeProps } from '../merge-props.js'
  import { ScrollArea, scrollAreaContext } from './scroll-area.svelte.js'

  let {
    ref = $bindable(null),
    /** When the bars show: 'hover', 'scroll', 'auto' (there is more to see) or 'always'. */
    type = 'hover',
    /** How long they stay after that, in milliseconds. */
    scrollHideDelay = 600,
    // Bars are always at the right and the bottom.
    // eslint-disable-next-line no-unused-vars
    dir = undefined,
    child = undefined,
    children = undefined,
    class: className = '',
    ...rest
  } = $props()

  const area = new ScrollArea({
    get type() {
      return type
    },
    get scrollHideDelay() {
      return scrollHideDelay
    },
  })
  scrollAreaContext.set(area)
  $effect(() => () => area.destroy())

  let own = $derived({
    ...mergeProps(
      {
        'data-scroll-area-root': '',
        onpointerenter: () => area.hover(true),
        onpointerleave: () => area.hover(false),
      },
      rest,
    ),
    class: ['relative overflow-hidden', className],
  })
</script>

<Part bind:ref props={own} {child} {children} />
