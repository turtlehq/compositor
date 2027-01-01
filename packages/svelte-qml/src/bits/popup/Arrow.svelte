<script>
  // A small square on its corner, half under the panel's edge, pointing at what opened it.
  import Part from '../Part.svelte'
  import { getRect, getSize } from '#platform'
  import { popupContext } from './popup.svelte.js'

  let { ref = $bindable(null), width = 8, height = 8, class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const popup = popupContext.get()
  let at = $derived.by(() => {
    const { x, y, side } = popup.place
    const anchor = popup.anchor ?? popup.trigger
    if (!anchor || !popup.content) return { x: 0, y: 0 }
    const from = 'width' in anchor ? anchor : getRect(anchor)
    const size = getSize(popup.content)
    const along = (start, length, panel, room, own) => Math.max(own, Math.min(room - own * 2, start + length / 2 - panel - own / 2))
    if (side === 'top' || side === 'bottom')
      return { x: along(from.x, from.width, x, size.width, width), y: side === 'top' ? size.height - height / 2 : -height / 2 }
    return { x: side === 'left' ? size.width - width / 2 : -width / 2, y: along(from.y, from.height, y, size.height, height) }
  })

  let own = $derived({
    'data-state': popup.state,
    'data-side': popup.place.side,
    [`data-${popup.name}-arrow`]: '',
    ...rest,
    x: Math.round(at.x),
    y: Math.round(at.y),
    width,
    height,
    class: ['absolute rotate-45', className],
  })
</script>

<Part bind:ref props={own} {child} {children} />
