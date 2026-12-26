<script>
  import { getToastContext } from './context.svelte.js'
  import { PRESS_MOTION } from '../mount-motion.js'

  let { toastId, class: className = '' } = $props()
  const ctx = getToastContext()

  function close() {
    if (toastId) ctx.dismiss(toastId)
  }
</script>

<button
  type="button"
  class={['self-end px-1.5 py-0.5 rounded-md hover:bg-accent text-muted-foreground', PRESS_MOTION, className]}
  aria-label="Dismiss notification"
  onclick={close}>
  <text class="text-xs text-muted-foreground">Dismiss</text>
</button>
