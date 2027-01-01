<script>
  import { untrack } from 'svelte'
  import { Popup, popupContext } from '../popup/popup.svelte.js'
  import { Tooltip, everywhere, providerContext, tooltipContext } from './tooltip.svelte.js'

  let {
    open = $bindable(false),
    onOpenChange = undefined,
    onOpenChangeComplete = undefined,
    triggerId = $bindable(null),
    tether = undefined,
    children = undefined,
    // Not given, these are the Provider's: delayDuration, disableHoverableContent,
    // disableCloseOnTriggerClick, disabled and ignoreNonKeyboardFocus.
    ...options
  } = $props()

  const provider = providerContext.find() ?? everywhere
  const popup = new Popup({
    name: 'tooltip',
    open: () => open,
    setOpen(next) {
      if (open === next) return
      open = next
      onOpenChange?.(next)
    },
    onComplete: (now) => onOpenChangeComplete?.(now),
  })
  // svelte-ignore state_referenced_locally
  const tooltip = new Tooltip(popup, provider, options, tether?.triggers ?? new Map())
  popupContext.set(popup)
  tooltipContext.set(tooltip)

  // Children first, so the triggers are known by now.
  $effect(() => {
    const id = triggerId
    if (id !== null) untrack(() => tooltip.activate(id))
  })
  $effect(() => {
    if (!open) return
    untrack(() => {
      tooltip.activateAny()
      provider.opened(tooltip)
    })
    return () => {
      tooltip.byFocus = false
      provider.closed(tooltip)
    }
  })
  $effect(() => {
    triggerId = tooltip.activeId
  })
  $effect(() => {
    if (tooltip.option('disabled')) untrack(() => tooltip.close())
  })
  $effect(() => {
    if (!tether) return
    tether.root = tooltip
    return () => {
      if (tether.root === tooltip) tether.root = null
    }
  })
  $effect(() => () => tooltip.stay())
</script>

{@render children?.({ open, triggerId: tooltip.activeId, payload: tooltip.payload })}
