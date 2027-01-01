<script>
  import Part from '../Part.svelte'
  import { NavigationMenu, navigationContext } from './navigation-menu.svelte.js'

  // A menu in a panel. One of its own is usually open from the start: give `value`.
  let {
    ref = $bindable(null),
    value = $bindable(''),
    onValueChange = undefined,
    orientation = 'horizontal',
    child = undefined,
    children = undefined,
    // As text goes from left to right only.
    dir: _1,
    ...rest
  } = $props()

  navigationContext.set(
    new NavigationMenu({
      value: () => value,
      setValue(next) {
        value = next
        onValueChange?.(next)
      },
      orientation: () => orientation,
      parent: navigationContext.get(),
    }),
  )
  let own = $derived({ 'data-orientation': orientation, 'data-navigation-menu-sub': '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
