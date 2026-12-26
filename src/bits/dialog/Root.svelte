<script>
  import { setDialogContext } from './context.svelte.js'
  import { Presence } from '../behaviors/presence.svelte.js'
  import { DIALOG_EXIT_MS } from '../mount-motion.js'

  let { open = $bindable(false), onOpenChange = undefined, children = undefined } = $props()

  const presence = new Presence(false, DIALOG_EXIT_MS)

  $effect(() => {
    presence.setPresent(open)
  })

  $effect(() => () => presence.destroy())

  function setOpen(next) {
    if (open === next) return
    open = next
    onOpenChange?.(next)
  }

  let triggerAnchor = $state(null)
  let titleId = $state(/** @type {string | null} */ (null))
  let descriptionId = $state(/** @type {string | null} */ (null))

  /** @param {string | null} id */
  function setTitleId(id) {
    titleId = id
  }

  /** @param {string | null} id */
  function setDescriptionId(id) {
    descriptionId = id
  }

  function setTriggerAnchor(node) {
    triggerAnchor = node
  }

  function clearTriggerAnchor(node) {
    if (triggerAnchor === node) triggerAnchor = null
  }

  setDialogContext({
    get open() {
      return open
    },
    get dataState() {
      return presence.state
    },
    get presence() {
      return presence
    },
    setOpen,
    setTriggerAnchor,
    clearTriggerAnchor,
    getTriggerAnchor() {
      return triggerAnchor
    },
    get titleId() {
      return titleId
    },
    get descriptionId() {
      return descriptionId
    },
    setTitleId,
    setDescriptionId,
  })
</script>

{@render children?.()}
