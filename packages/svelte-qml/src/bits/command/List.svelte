<script>
  // What scrolls.
  import Part from '../Part.svelte'
  import { uniqueId } from '../context.js'
  import { commandContext } from './command.svelte.js'

  let { ref = $bindable(null), id = uniqueId('command-list'), class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const command = commandContext.get()
  $effect(() => {
    command.listId = id
    return () => (command.listId = undefined)
  })
  function attach(node) {
    command.list = node
    return () => {
      if (command.list === node) command.list = null
    }
  }

  // A column, as results are sorted with `order`.
  let own = $derived({ id, role: 'listbox', 'aria-label': 'Suggestions', 'data-command-list': '', ...rest, class: ['flex flex-col', className] })
</script>

<Part bind:ref props={own} {attach} {child} {children} />
