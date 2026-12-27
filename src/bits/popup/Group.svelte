<script>
  import Part from '../Part.svelte'
  import { groupContext, popupContext } from './popup.svelte.js'

  let { ref = $bindable(null), kind = 'group', child = undefined, children = undefined, ...rest } = $props()

  const popup = popupContext.get()
  let headingId = $state()
  groupContext.set({
    setHeading: (id) => (headingId = id),
  })

  let own = $derived({ role: 'group', 'aria-labelledby': headingId, [`data-${popup.name}-${kind}`]: '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
