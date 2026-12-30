<script>
  import { untrack } from 'svelte'
  import Part from '../Part.svelte'
  import { uniqueId } from '../context.js'
  import { navigationContext, navigationItemContext } from './navigation-menu.svelte.js'

  let {
    ref = $bindable(null),
    value = uniqueId('navigation-item'),
    openOnHover = true,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const nav = navigationContext.get()
  let trigger = $state.raw(null)
  let content = $state.raw(null)
  let panel = $state.raw(null)
  let motion = $state.raw(undefined)
  const item = {
    nav,
    id: uniqueId('navigation'),
    get value() {
      return value
    },
    get openOnHover() {
      return openOnHover
    },
    get open() {
      return nav.value === value
    },
    get trigger() {
      return trigger
    },
    set trigger(node) {
      trigger = node
    },
    /** The panel's element. */
    get content() {
      return content
    },
    set content(node) {
      content = node
    },
    /** What the Content was given, for the Viewport to show. */
    get panel() {
      return panel
    },
    set panel(next) {
      panel = next
    },
    get motion() {
      return motion
    },
    set motion(next) {
      motion = next
    },
  }
  navigationItemContext.set(item)
  $effect.pre(() => {
    untrack(() => (nav.items = nav.items.concat([item])))
    return () => untrack(() => (nav.items = nav.items.filter((other) => other !== item)))
  })

  let own = $derived({ role: 'listitem', 'data-navigation-menu-item': '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
