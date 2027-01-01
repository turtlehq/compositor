<script>
  import { setToastContext } from './context.svelte.js'

  let { duration = 5000, swipeDirection = 'right', children = undefined } = $props()

  /** @type {import('./context.svelte.js').ToastRecord[]} */
  let toasts = $state([])

  function dismiss(id) {
    const idx = toasts.findIndex((t) => t.id === id)
    if (idx === -1) return
    toasts[idx] = { ...toasts[idx], open: false }
    setTimeout(() => {
      toasts = toasts.filter((t) => t.id !== id)
    }, 150)
  }

  /**
   * @param {{ title?: string, description?: string, duration?: number, variant?: string }} payload
   */
  function publish(payload = {}) {
    const id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `toast-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    const ms = payload.duration ?? duration
    const record = {
      id,
      open: true,
      title: payload.title,
      description: payload.description,
      duration: ms,
      variant: payload.variant,
    }
    toasts = [...toasts, record]
    if (ms > 0) {
      setTimeout(() => dismiss(id), ms)
    }
    return id
  }

  setToastContext({
    get toasts() {
      return toasts
    },
    publish,
    dismiss,
    get swipeDirection() {
      return swipeDirection
    },
  })
</script>

{@render children?.()}
