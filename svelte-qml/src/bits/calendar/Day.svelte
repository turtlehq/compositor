<script>
  import { focus } from '#platform'
  import Part from '../Part.svelte'
  import { mergeProps } from '../merge-props.js'
  import { cellContext } from './calendar.svelte.js'
  import { isSameDay } from './dates.js'

  let { ref = $bindable(null), child = undefined, children = undefined, ...rest } = $props()

  const cell = cellContext.get()
  const { root } = cell
  const attach = (node) => root.register(cell.props.date, cell.props.month, node)
  const over = () => {
    if (!cell.disabled) root.choice.hover(cell.date)
  }

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        'aria-label': root.format.full(cell.date),
        ...cell.attributes,
        disabled: cell.disabled,
        tabindex: !cell.disabled && isSameDay(cell.date, root.tabStop) ? 0 : -1,
        [root.part('day')]: '',
        onclick: () => {
          // Safari doesn't, nor does Qt.
          if (ref) focus(ref, { preventScroll: true })
          root.press(cell.date)
        },
        onpointerenter: over,
        onfocus: over,
        onkeydown: (event) => root.onkeydown(event, cell.date, cell.props.month),
      },
      rest,
    ),
  )
</script>

{#snippet number()}<text>{cell.told.day}</text>{/snippet}

<Part as="button" bind:ref props={own} {attach} told={cell.told} {child} children={children ?? number} />
