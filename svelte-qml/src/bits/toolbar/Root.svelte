<script>
  import Part from '../Part.svelte'
  import { RovingFocus } from '../behaviors/roving-focus.svelte.js'
  import { toolbarContext } from './context.js'

  let {
    ref = $bindable(null),
    loop = true,
    orientation = 'horizontal',
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const roving = new RovingFocus({ typeahead: false, orientation: () => orientation, loop: () => loop })
  toolbarContext.set({
    roving,
    get orientation() {
      return orientation
    },
  })

  let own = $derived({
    role: 'toolbar',
    'data-orientation': orientation,
    'data-toolbar-root': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
