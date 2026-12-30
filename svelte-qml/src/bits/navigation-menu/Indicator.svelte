<script>
  // Marks the button whose panel is open. Goes in the List, and takes its place along it.
  import { untrack } from 'svelte'
  import { getRect, onMoved } from '#platform'
  import Part from '../Part.svelte'
  import { Presence } from '../behaviors/presence.svelte.js'
  import { DIALOG_EXIT_MS } from '../mount-motion.js'
  import { navigationContext } from './navigation-menu.svelte.js'

  let { ref = $bindable(null), forceMount = false, class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const nav = navigationContext.get()
  let visible = $derived(nav.value !== '')
  let place = $state.raw(null)

  const presence = new Presence(false, DIALOG_EXIT_MS)
  $effect.pre(() => {
    const now = visible
    untrack(() => presence.setPresent(now))
  })
  $effect(() => () => presence.destroy())

  $effect(() => {
    const trigger = nav.item(nav.value)?.trigger
    const { list } = nav
    if (!trigger || !list) return
    const measure = () => {
      const a = getRect(trigger)
      const b = getRect(list)
      const next = nav.orientation() === 'vertical' ? { y: a.y - b.y, height: a.height } : { x: a.x - b.x, width: a.width }
      const last = untrack(() => place)
      if (!last || last.x !== next.x || last.y !== next.y || last.width !== next.width || last.height !== next.height) place = next
    }
    measure()
    return onMoved(trigger, measure)
  })

  let own = $derived({
    'aria-hidden': true,
    'data-state': visible ? 'visible' : 'hidden',
    'data-orientation': nav.orientation(),
    'data-navigation-menu-indicator': '',
    ...place,
    ...rest,
    class: ['absolute', className],
  })
</script>

{#if place && (forceMount || presence.mounted)}
  <Part bind:ref props={own} {child} {children} />
{/if}
