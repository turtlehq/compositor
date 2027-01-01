<script>
  // Around everything in the List, to know how tall that is: --bits-command-list-height.
  import Part from '../Part.svelte'
  import { watchSize } from '../behaviors/watch-size.js'
  import { setElementCssVars } from '../sync-css-vars.js'
  import { commandContext } from './command.svelte.js'

  let { ref = $bindable(null), class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const command = commandContext.get()
  let height = $state(0)
  const attach = (node) => watchSize(node, (size) => (height = size.height))
  $effect(() => {
    if (command.list) setElementCssVars(command.list, { '--bits-command-list-height': `${height}px` })
  })

  let own = $derived({ 'data-command-viewport': '', ...rest, class: ['flex flex-col shrink-0', className] })
</script>

<Part bind:ref props={own} {attach} {child} {children} />
