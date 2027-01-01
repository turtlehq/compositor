<script>
  import Part from '../Part.svelte'
  import { navigationContext } from './navigation-menu.svelte.js'

  let { ref = $bindable(null), class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const nav = navigationContext.get()
  function attach(node) {
    nav.list = node
    return () => {
      if (nav.list === node) nav.list = null
    }
  }
  // `relative`, for the Indicator in it.
  let own = $derived({ role: 'list', 'data-orientation': nav.orientation(), 'data-navigation-menu-list': '', ...rest, class: ['relative', className] })
</script>

<Part bind:ref props={own} {attach} {child} {children} />
