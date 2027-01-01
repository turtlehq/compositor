<script>
  // At the end of a long list, while there is more that way. Scrolls while the pointer is on it.
  import { setScroll } from '#platform'
  import Part from '../Part.svelte'
  import { mergeProps } from '../merge-props.js'
  import { listboxContext } from './listbox.svelte.js'

  let { ref = $bindable(null), way, delay = () => 50, child = undefined, children = undefined, ...rest } = $props()

  const list = listboxContext.get()
  let shown = $derived(way < 0 ? list.scroll.y > 0.5 : list.scroll.y < list.scroll.max - 0.5)
  let timer = null

  function stop() {
    clearTimeout(timer)
    timer = null
  }
  function step(count) {
    timer = setTimeout(() => {
      if (!list.viewport || !list.popup.open) return stop()
      setScroll(list.viewport, list.scroll.y + way * list.rowHeight())
      step(count + 1)
    }, delay(count))
  }
  const begin = () => {
    if (timer === null) step(0)
  }
  // It goes at the end of the list, without the pointer leaving it first.
  $effect(() => {
    if (!shown) stop()
    return stop
  })

  let own = $derived(
    mergeProps(
      {
        'aria-hidden': true,
        [`data-${list.name}-scroll-${way < 0 ? 'up' : 'down'}-button`]: '',
        onpointerdown: begin,
        onpointermove: begin,
        onpointerleave: stop,
      },
      rest,
    ),
  )
</script>

{#if shown}
  <Part bind:ref props={own} {child} {children} />
{/if}
