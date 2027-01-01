<script>
  import Portal from '../popup/Portal.svelte'
  import { listboxContext } from './listbox.svelte.js'

  let props = $props()
  const popup = listboxContext.get().popup
</script>

<Portal {...props} {popup} />
