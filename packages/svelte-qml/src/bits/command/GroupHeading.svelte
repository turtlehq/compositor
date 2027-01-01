<script>
  import { textOf } from '#platform'
  import { untrack } from 'svelte'
  import Part from '../Part.svelte'
  import { uniqueId } from '../context.js'
  import { commandGroupContext } from './command.svelte.js'

  let { ref = $bindable(null), id = uniqueId('command-heading'), child = undefined, children = undefined, ...rest } = $props()

  const group = commandGroupContext.get()
  function attach(node) {
    const mine = id
    group.heading = node
    // Its text is only now being put in it.
    queueMicrotask(() => {
      if (group.heading === node) group.setHeading(mine, textOf(node))
    })
    return () => {
      if (group.heading !== node) return
      group.heading = null
      untrack(() => group.setHeading(undefined, ''))
    }
  }

  let own = $derived({ id, 'data-command-group-heading': '', ...rest })
</script>

<Part bind:ref props={own} {attach} {child} {children} />
