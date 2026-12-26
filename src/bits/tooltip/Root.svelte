<script>
  import { setTooltipContext } from './context.svelte.js'

  let { delayDuration = 250, side = 'top', align = 'center', sideOffset = 6, children = undefined } = $props()

  let open = $state(false)
  let triggerEl = $state(null)
  let timer = null

  function setTriggerEl(node) {
    triggerEl = node
  }

  function clearTriggerEl(node) {
    if (triggerEl === node) triggerEl = null
  }

  function scheduleOpen() {
    clearTimeout(timer)
    timer = setTimeout(() => {
      open = true
    }, delayDuration)
  }

  function close() {
    clearTimeout(timer)
    open = false
  }

  setTooltipContext({
    get open() {
      return open
    },
    get dataState() {
      return open ? 'delayed-open' : 'closed'
    },
    get side() {
      return side
    },
    get align() {
      return align
    },
    get sideOffset() {
      return sideOffset
    },
    getTriggerEl: () => triggerEl,
    setTriggerEl,
    clearTriggerEl,
    scheduleOpen,
    close,
  })
</script>

{@render children?.()}
