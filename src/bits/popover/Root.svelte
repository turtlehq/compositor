<script>
  import { setPopoverContext } from './context.svelte.js'
  import { Presence } from '../behaviors/presence.svelte.js'
  import { POPOVER_EXIT_MS } from '../mount-motion.js'

  let {
    open = $bindable(false),
    anchor = null,
    side = 'bottom',
    align = 'start',
    sideOffset = 6,
    onOpenChange = undefined,
    children = undefined,
  } = $props()

  const presence = new Presence(false, POPOVER_EXIT_MS)

  $effect(() => {
    presence.setPresent(open)
  })

  $effect(() => () => presence.destroy())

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

  setPopoverContext({
    get open() {
      return open
    },
    get dataState() {
      return presence.state
    },
    get presence() {
      return presence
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
