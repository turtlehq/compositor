<script>
  // One place for all panels, as big as the one that is open: its size is in
  // `--bits-navigation-menu-viewport-width` and `-height`.
  import { untrack } from 'svelte'
  import { getSize, onMoved } from '#platform'
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { Presence } from '../behaviors/presence.svelte.js'
  import { DIALOG_EXIT_MS } from '../mount-motion.js'
  import { setElementCssVars } from '../sync-css-vars.js'
  import { navigationContext } from './navigation-menu.svelte.js'
  import Panel from './Panel.svelte'

  let { ref = $bindable(null), forceMount = false, class: className = '', child = undefined, ...rest } = $props()

  const nav = navigationContext.get()
  nav.viewport = true
  let open = $derived(nav.value !== '')
  let node = $state.raw(null)

  const presence = new Presence(false, DIALOG_EXIT_MS)
  $effect.pre(() => {
    const now = open
    untrack(() => presence.setPresent(now))
  })
  $effect(() => () => {
    presence.destroy()
    nav.viewport = false
  })

  function attach(el) {
    node = el
    return () => (node = null)
  }

  $effect(() => {
    const content = nav.item(nav.value)?.content
    if (!node || !content) return
    const at = node
    const measure = () => {
      const { width, height } = getSize(content)
      if (!width || !height) return
      setElementCssVars(at, {
        '--bits-navigation-menu-viewport-width': `${Math.ceil(width)}px`,
        '--bits-navigation-menu-viewport-height': `${Math.ceil(height)}px`,
      })
    }
    measure()
    return onMoved(content, measure)
  })

  let own = $derived(
    mergeProps(
      {
        'data-state': open ? 'open' : 'closed',
        'data-orientation': nav.orientation(),
        'data-starting-style': flag(presence.startingStyle),
        'data-ending-style': flag(presence.endingStyle),
        'data-navigation-menu-viewport': '',
        onpointerenter: () => nav.stay(),
        onpointerleave: () => nav.leave(),
        class: ['relative', className],
      },
      rest,
    ),
  )
</script>

{#snippet children()}
  {#each nav.items as item (item.id)}
    {#if item.panel}
      <Panel {item} stacked {...item.panel.props} bind:ref={() => item.panel?.ref, (el) => item.panel && (item.panel.ref = el)} />
    {/if}
  {/each}
{/snippet}

{#if forceMount || presence.mounted}
  <Part bind:ref props={own} {attach} {child} {children} />
{/if}
