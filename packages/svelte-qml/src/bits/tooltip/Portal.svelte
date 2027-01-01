<script>
  import Portal from '../popup/Portal.svelte'
  import { tooltipContext } from './tooltip.svelte.js'

  let props = $props()
  const { popup } = tooltipContext.get()
</script>

<Portal {...props} {popup} />
