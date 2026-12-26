<script>
  import { setDropdownContext } from './context.svelte.js'

  let {
    open = $bindable(false),
    anchor = null,
    side = 'bottom',
    align = 'start',
    sideOffset = 6,
    onOpenChange = undefined,
    children = undefined,
  } = $props()

  let triggerAnchor = $state(null)

  function getAnchor() {
    return anchor ?? triggerAnchor
  }

  function setTriggerAnchor(node) {
    triggerAnchor = node
  }

  function clearTriggerAnchor(node) {
    if (triggerAnchor === node) triggerAnchor = null
  }

  function setOpen(next) {
    if (open === next) return
    open = next
    onOpenChange?.(next)
  }

  function toggleOpen() {
    setOpen(!open)
  }

  setDropdownContext({
    get open() {
      return open
    },
    get dataState() {
      return open ? 'open' : 'closed'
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
    getAnchor,
    setTriggerAnchor,
    clearTriggerAnchor,
    setOpen,
    toggleOpen,
  })
</script>

{@render children?.()}
