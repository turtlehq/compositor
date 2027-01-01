<script>
  // What a Content is, wherever it is shown.
  import { untrack } from 'svelte'
  import { contains, focus, getActiveNode, getFocusableDescendants } from '#platform'
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { Presence } from '../behaviors/presence.svelte.js'
  import { registerDismissableLayer } from '../behaviors/dismissable.svelte.js'
  import { DIALOG_EXIT_MS } from '../mount-motion.js'
  import { askFirst } from '../popup/popup.svelte.js'
  import { navigationContext, navigationItemContext } from './navigation-menu.svelte.js'

  let {
    item,
    ref = $bindable(null),
    /** Is it in the Viewport, over the one that leaves? */
    stacked = false,
    forceMount = false,
    onEscapeKeydown = undefined,
    onInteractOutside = undefined,
    class: className = '',
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  // svelte-ignore state_referenced_locally
  const { nav } = item
  // In the Viewport the item isn't around it.
  navigationContext.set(nav)
  // svelte-ignore state_referenced_locally
  navigationItemContext.set(item)

  const presence = new Presence(false, DIALOG_EXIT_MS)
  $effect.pre(() => {
    const now = item.open
    untrack(() => presence.setPresent(now))
  })
  $effect(() => () => presence.destroy())

  function attach(node) {
    item.content = node
    return () => {
      if (item.content === node) item.content = null
    }
  }

  $effect(() => {
    const node = item.content
    if (!node || !item.open || nav.parent) return
    return registerDismissableLayer({
      getContent: () => node,
      getInside: () => [nav.list],
      onDismiss: (event) => {
        if (askFirst(event.type === 'keydown' ? onEscapeKeydown : onInteractOutside)) nav.dismiss()
      },
    })
  })

  const STEP = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }
  function onkeydown(event) {
    // A menu in this panel, or a text field, may have used it.
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const all = getFocusableDescendants(item.content)
    const at = all.indexOf(getActiveNode())
    if (event.key === 'Tab') {
      if (at === 0 && event.shiftKey) {
        event.preventDefault()
        focus(item.trigger)
      } else if (at === all.length - 1 && !event.shiftKey && !nav.parent) {
        // In the Viewport it isn't next to its button. Go on from there.
        const next = nav.after(item.value)
        if (next) {
          event.preventDefault()
          focus(next)
        }
        nav.set('')
      }
      return
    }
    const step = STEP[event.key]
    if (!step || at < 0 || ['input', 'textarea'].includes(event.target?.name ?? event.target?.localName)) return
    event.preventDefault()
    if (all[at + step]) focus(all[at + step])
  }

  let own = $derived(
    mergeProps(
      {
        id: item.id,
        'data-state': item.open ? 'open' : 'closed',
        'data-orientation': nav.orientation(),
        'data-motion': item.motion,
        'data-starting-style': flag(presence.startingStyle),
        'data-ending-style': flag(presence.endingStyle),
        'data-navigation-menu-content': '',
        onpointerenter: () => stacked || nav.stay(),
        onpointerleave: () => stacked || nav.leave(),
        // In Qt only an element that listens keeps a click from what is behind it.
        onclick: () => {},
        onkeydown,
      },
      rest,
    ),
  )
</script>

{#if forceMount || presence.mounted}
  <Part bind:ref props={{ ...own, class: [stacked && 'absolute left-0 top-0', className] }} {attach} told={{ open: item.open }} {child} {children} />
{/if}
