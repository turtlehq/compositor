<script>
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { checkboxGroupContext } from './context.js'

  let { ref = $bindable(null), id = uniqueId('checkbox-label'), child = undefined, children = undefined, ...rest } = $props()

  const group = checkboxGroupContext.get()
  $effect(() => {
    group.setLabelId(id)
    return () => group.setLabelId(undefined)
  })
  let own = $derived({ id, 'data-disabled': flag(group.disabled), 'data-checkbox-group-label': '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
