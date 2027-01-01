<script>
  // Between groups. Away while searching, as those are sorted then.
  import Part from '../Part.svelte'
  import { commandContext } from './command.svelte.js'

  let { ref = $bindable(null), forceMount = false, class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const command = commandContext.get()
  let own = $derived({ 'aria-hidden': true, 'data-command-separator': '', ...rest, class: ['shrink-0', className] })
</script>

{#if forceMount || !command.search}
  <Part bind:ref props={own} {child} {children} />
{/if}
