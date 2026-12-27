<script>
  import Portal from '../popup/Portal.svelte'
  import { linkPreviewContext } from './context.js'

  let props = $props()
  const { popup } = linkPreviewContext.get()
</script>

<Portal {...props} {popup} />
