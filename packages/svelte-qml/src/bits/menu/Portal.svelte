<script>
  import Portal from '../popup/Portal.svelte'
  import { menuContext } from './menu.svelte.js'

  let props = $props()
  const popup = menuContext.get().popup
</script>

<Portal {...props} {popup} />
