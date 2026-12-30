<script>
  // Shown when nothing fits.
  import Part from '../Part.svelte'
  import { commandContext } from './command.svelte.js'

  let { ref = $bindable(null), forceMount = false, class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const command = commandContext.get()
  let own = $derived({ role: 'presentation', 'data-command-empty': '', ...rest, class: ['shrink-0', className] })
</script>

{#if forceMount || (command.ready && command.count === 0)}
  <Part bind:ref props={own} {child} {children} />
{/if}
