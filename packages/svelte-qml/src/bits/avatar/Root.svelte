<script>
  import Part from '../Part.svelte'
  import { avatarContext } from './context.js'

  let {
    ref = $bindable(null),
    /** 'loading', 'loaded' or 'error' */
    loadingStatus = $bindable('loading'),
    onLoadingStatusChange = undefined,
    /** How long to wait before showing a picture that has loaded, in milliseconds. */
    delayMs = 0,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  avatarContext.set({
    get status() {
      return loadingStatus
    },
    get delayMs() {
      return delayMs
    },
    setStatus(next) {
      if (loadingStatus === next) return
      loadingStatus = next
      onLoadingStatusChange?.(next)
    },
  })

  let own = $derived({ 'data-status': loadingStatus, 'data-avatar-root': '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
