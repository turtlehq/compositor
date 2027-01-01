<script>
  // The panel. It places itself beside what opened it, and closes on Escape or a press
  // outside. `inPlace` leaves it where the page puts it.
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { getRect, getViewport } from '#platform'
  import { registerDismissableLayer } from '../behaviors/dismissable.svelte.js'
  import { bindFloatingPosition } from '../behaviors/floating.svelte.js'
  import { setElementCssVars } from '../sync-css-vars.js'

  /* eslint-disable no-unused-vars */
  let {
    ref = $bindable(null),
    popup,
    inPlace = false,
    side = 'bottom',
    sideOffset = 0,
    align = 'center',
    alignOffset = 0,
    avoidCollisions = true,
    collisionPadding = 0,
    customAnchor = null,
    onEscapeKeydown = undefined,
    escapeKeydownBehavior = 'close',
    onInteractOutside = undefined,
    interactOutsideBehavior = 'close',
    /** Other nodes where a press doesn't close it. */
    getInside = undefined,
    onDismiss = () => popup.close(),
    attach = undefined,
    told = {},
    class: className = '',
    child = undefined,
    children = undefined,
    // Bits UI has these too. Here they do nothing, and mustn't end up on the element.
    forceMount: _1,
    trapFocus: _2,
    preventScroll: _3,
    preventOverflowTextSelection: _4,
    onFocusOutside: _5,
    sticky: _6,
    strategy: _7,
    hideWhenDetached: _8,
    updatePositionStrategy: _9,
    collisionBoundary: _10,
    arrowPadding: _11,
    dir: _12,
    ...rest
  } = $props()

  let presence = $derived(popup.presence)
  let node = $state.raw(null)
  // In Qt only an element that listens catches a click. Otherwise it would reach what is
  // behind the panel.
  const swallow = () => {}

  function attachContent(el) {
    node = el
    popup.content = el
    const off = attach?.(el)
    return () => {
      off?.()
      node = null
      if (popup.content === el) popup.content = null
    }
  }

  $effect(() => {
    if (!node || inPlace) return
    const anchor = customAnchor ?? popup.anchor ?? popup.trigger
    if (!anchor) return
    const opts = { side, sideOffset, align, alignOffset, collisionPadding, flip: avoidCollisions, shift: avoidCollisions }
    return bindFloatingPosition(
      () => anchor,
      () => node,
      () => opts,
      (place) => {
        popup.place = place
        const at = 'width' in anchor ? anchor : getRect(anchor)
        const { height } = getViewport()
        const space = place.side === 'top' ? at.y : place.side === 'bottom' ? height - at.y - at.height : height
        const sizes = { 'anchor-width': at.width, 'anchor-height': at.height, 'content-available-height': space - sideOffset - collisionPadding }
        for (const [name, size] of Object.entries(sizes)) {
          const px = `${Math.max(0, Math.round(size))}px`
          setElementCssVars(node, { [`--bits-${popup.name}-${name}`]: px, [`--bits-${name}`]: px })
        }
      },
    )
  })

  // These may come through a spread, and then change with all of it. Starting again would
  // put this panel over those opened from it.
  let onEscape = $derived(escapeKeydownBehavior)
  let onOutside = $derived(interactOutsideBehavior)

  // Only while it is open: one on its way out no longer takes a press or Escape.
  $effect(() => {
    if (!node || !popup.open) return
    return registerDismissableLayer({
      getContent: () => node,
      getTrigger: () => popup.trigger,
      getInside: () => [...(getInside?.() ?? []), customAnchor && !('width' in customAnchor) ? customAnchor : null],
      escapeKeydownBehavior: onEscape,
      interactOutsideBehavior: onOutside,
      onDismiss: (event) => {
        const before = event.defaultPrevented
        ;(event.type === 'keydown' ? onEscapeKeydown : onInteractOutside)?.(event)
        if (event.defaultPrevented && !before) return
        onDismiss(event)
      },
    })
  })

  let placed = $derived(inPlace ? {} : { x: popup.place.x, y: popup.place.y })
  let own = $derived(
    mergeProps(
      {
        id: popup.id,
        'data-state': popup.state,
        'data-side': inPlace ? undefined : popup.place.side,
        'data-align': inPlace ? undefined : popup.place.align,
        'data-starting-style': flag(presence.startingStyle),
        'data-ending-style': flag(presence.endingStyle),
        [`data-${popup.name}-content`]: '',
        onclick: swallow,
      },
      rest,
    ),
  )
  // A `child` puts the place on an element of its own, around the panel.
  let props = $derived(child || inPlace ? { ...own, class: className } : { ...own, ...placed, class: ['absolute', className] })
</script>

{#if presence.mounted}
  <Part
    bind:ref
    {props}
    attach={attachContent}
    told={{ ...told, open: popup.open, wrapperProps: { ...placed, class: 'absolute' } }}
    {child}
    {children} />
{/if}
