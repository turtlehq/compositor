<script>
  import Portal from '../popup/Portal.svelte'
  import { popoverContext } from './popover.svelte.js'

  let props = $props()
  const { popup } = popoverContext.get()
</script>

<Portal {...props} {popup} />
