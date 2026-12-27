<script>
  import Part from '../Part.svelte'
  import { uniqueId } from '../context.js'
  import { groupContext, menuContext } from './menu.svelte.js'

  let { ref = $bindable(null), id = uniqueId('menu-heading'), child = undefined, children = undefined, ...rest } = $props()

  const menu = menuContext.get()
  const group = groupContext.find()
  $effect(() => {
    group?.setHeading(id)
    return () => group?.setHeading(undefined)
  })

  let own = $derived({ id, [`data-${menu.name}-group-heading`]: '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
