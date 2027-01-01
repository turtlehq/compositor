<script>
  // examples/Sidebar.svelte, with Ctrl+O to change how it closes.
  import { onWindowKeyDown } from '#platform'
  import Sidebar from '../../examples/Sidebar.svelte'

  let collapsible = $state('icon')
  $effect(() => onWindowKeyDown((event) => {
    if (event.ctrlKey && event.key.toLowerCase() === 'o') collapsible = collapsible === 'icon' ? 'offcanvas' : 'icon'
  }))
</script>

<Sidebar {collapsible} />
