<script>
  import { setDatePickerContext } from './context.svelte.js'
  import { Presence } from '../behaviors/presence.svelte.js'
  import { POPOVER_EXIT_MS } from '../mount-motion.js'
  import { defaultPlaceholderMonth } from '../calendar/date-math.js'

  let {
    open = $bindable(false),
    value = $bindable(null),
    placeholder = $bindable(defaultPlaceholderMonth()),
    closeOnSelect = true,
    side = 'bottom',
    align = 'start',
    sideOffset = 6,
    onOpenChange = undefined,
    onValueChange = undefined,
    children = undefined,
  } = $props()

  const presence = new Presence(false, POPOVER_EXIT_MS)

  $effect(() => {
    presence.setPresent(open)
  })

  $effect(() => () => presence.destroy())

  let triggerAnchor = $state(null)

  function setOpen(next) {
    if (open === next) return
    open = next
    onOpenChange?.(next)
  }

  function toggleOpen() {
    setOpen(!open)
  }

  function setTriggerAnchor(node) {
    triggerAnchor = node
  }

  function clearTriggerAnchor(node) {
    if (triggerAnchor === node) triggerAnchor = null
  }

  function pickDate(next) {
    value = next
    onValueChange?.(next)
    if (closeOnSelect && next) setOpen(false)
  }

  function setPlaceholder(next) {
    placeholder = next
  }

  setDatePickerContext({
    get open() {
      return open
    },
    get dataState() {
      return presence.state
    },
    get presence() {
      return presence
    },
    get value() {
      return value
    },
    pickDate,
    get placeholder() {
      return placeholder
    },
    setPlaceholder,
    get side() {
      return side
    },
    get align() {
      return align
    },
    get sideOffset() {
      return sideOffset
    },
    setOpen,
    toggleOpen,
    setTriggerAnchor,
    clearTriggerAnchor,
    getAnchor() {
      return triggerAnchor
    },
  })
</script>

{@render children?.()}