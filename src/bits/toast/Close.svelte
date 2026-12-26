<script>
  import { getToastContext } from './context.svelte.js'

  let { toastId, class: className = '' } = $props()
  const ctx = getToastContext()

  function close() {
    if (toastId) ctx.dismiss(toastId)
  }
</script>

<button
  type="button"
  class={['self-end px-1.5 py-0.5 rounded-md hover:bg-zinc-800 text-zinc-400', className]}
  aria-label="Dismiss notification"
  onclick={close}>
  <text class="text-xs text-zinc-400">Dismiss</text>
</button>
