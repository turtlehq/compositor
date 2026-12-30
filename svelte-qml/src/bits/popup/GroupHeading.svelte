<script>
  import Part from '../Part.svelte'
  import { uniqueId } from '../context.js'
  import { groupContext, popupContext } from './popup.svelte.js'

  let { ref = $bindable(null), id = uniqueId('group-heading'), child = undefined, children = undefined, ...rest } = $props()

  const popup = popupContext.get()
  const group = groupContext.find()
  $effect(() => {
    group?.setHeading(id)
    return () => group?.setHeading(undefined)
  })

  let own = $derived({ id, [`data-${popup.name}-group-heading`]: '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
