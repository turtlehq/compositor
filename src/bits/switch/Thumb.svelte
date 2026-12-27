<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { switchContext } from './context.js'

  let { ref = $bindable(null), child = undefined, children = undefined, ...rest } = $props()

  const root = switchContext.get()
  let own = $derived({
    'data-state': root.checked ? 'checked' : 'unchecked',
    'data-checked': flag(root.checked),
    'data-switch-thumb': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} told={{ checked: root.checked }} {child} {children} />
