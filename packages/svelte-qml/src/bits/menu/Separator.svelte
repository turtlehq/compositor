<script>
  import Part from '../Part.svelte'
  import { menuContext } from './menu.svelte.js'

  let { ref = $bindable(null), child = undefined, children = undefined, ...rest } = $props()

  const menu = menuContext.get()
  let own = $derived({
    role: 'separator',
    'data-orientation': 'horizontal',
    'data-menu-separator': '',
    [`data-${menu.name}-separator`]: '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
