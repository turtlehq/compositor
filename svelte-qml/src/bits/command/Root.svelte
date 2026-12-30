<script>
  import { untrack } from 'svelte'
  import Part from '../Part.svelte'
  import { mergeProps } from '../merge-props.js'
  import { Command, commandContext } from './command.svelte.js'

  let {
    ref = $bindable(null),
    /** The marked item's. */
    value = $bindable(''),
    onValueChange = undefined,
    onStateChange = undefined,
    /** For screen readers. */
    label = '',
    /** (value, search, keywords) => how well it fits, from 0 to 1. */
    filter = undefined,
    /** false when the app shows only what fits by itself. */
    shouldFilter = true,
    loop = false,
    vimBindings = true,
    /** How many items are in a row, for a grid. */
    columns = null,
    disablePointerSelection = false,
    disableInitialScroll = false,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const command = new Command(
    {
      get value() {
        return value
      },
      get label() {
        return label
      },
      get filter() {
        return filter
      },
      get shouldFilter() {
        return shouldFilter
      },
      get loop() {
        return loop
      },
      get vimBindings() {
        return vimBindings
      },
      get columns() {
        return columns
      },
      get disablePointerSelection() {
        return disablePointerSelection
      },
      get disableInitialScroll() {
        return disableInitialScroll
      },
    },
    (next) => {
      value = next
      onValueChange?.(next)
    },
  )
  commandContext.set(command)

  // The items' own effects come before this one, so they are on the page by now.
  $effect(() => {
    void [command.search, value]
    const items = command.enabled()
    untrack(() => {
      command.ready = true
      command.keepMarked(items)
    })
  })
  $effect(() => () => command.stop())
  $effect(() => {
    if (!onStateChange) return
    const { search, count } = command
    const shown = command.entries.filter((entry) => command.shows(entry))
    const filtered = { count, items: shown.map((entry) => entry.value()) }
    const now = { search, value, filtered }
    untrack(() => onStateChange(now))
  })

  let own = $derived(
    mergeProps(
      {
        role: 'application',
        'aria-label': label || undefined,
        tabindex: -1,
        'data-command-root': '',
        onkeydown: (event) => command.onKeyDown(event),
      },
      rest,
    ),
  )
</script>

<Part bind:ref props={own} {child} {children} />
