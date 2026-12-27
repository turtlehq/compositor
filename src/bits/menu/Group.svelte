<script>
  import Part from '../Part.svelte'
  import { groupContext, menuContext } from './menu.svelte.js'

  let { ref = $bindable(null), kind = 'group', child = undefined, children = undefined, ...rest } = $props()

  const menu = menuContext.get()
  let headingId = $state()
  groupContext.set({
    setHeading: (id) => (headingId = id),
  })

  let own = $derived({ role: 'group', 'aria-labelledby': headingId, [`data-${menu.name}-${kind}`]: '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
