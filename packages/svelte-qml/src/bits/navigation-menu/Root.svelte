<script>
  import Part from '../Part.svelte'
  import { NavigationMenu, navigationContext } from './navigation-menu.svelte.js'

  let {
    ref = $bindable(null),
    value = $bindable(''),
    onValueChange = undefined,
    delayDuration = 200,
    skipDelayDuration = 300,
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
      delay: () => delayDuration,
      skipDelay: () => skipDelayDuration,
    }),
  )
  let own = $derived({ role: 'navigation', 'data-orientation': orientation, 'data-navigation-menu-root': '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
