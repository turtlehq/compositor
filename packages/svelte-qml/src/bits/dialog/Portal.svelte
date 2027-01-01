<script>
  import Portal from '../popup/Portal.svelte'
  import { dialogContext } from './dialog.svelte.js'

  let props = $props()
  const popup = dialogContext.get()
</script>

<Portal {...props} {popup} />
