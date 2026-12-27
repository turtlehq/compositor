<script>
  import Part from '../Part.svelte'
  import { commandGroupContext } from './command.svelte.js'

  let { ref = $bindable(null), class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const group = commandGroupContext.get()
  let own = $derived({ role: 'group', 'aria-labelledby': group.headingId, 'data-command-group-items': '', ...rest, class: ['flex flex-col', className] })
</script>

<Part bind:ref props={own} {child} {children} />
