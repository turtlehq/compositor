<script>
  import BaseItem from './BaseItem.svelte'
  import { uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { menuContext } from './menu.svelte.js'

  let { ref = $bindable(null), id = uniqueId('menu-item'), openDelay = 0, disabled = false, ...rest } = $props()

  const sub = menuContext.get()
  const menu = sub.parent
  let timer
  $effect(() => {
    sub.itemId = id
    sub.labelledBy = id
  })
  $effect(() => () => clearTimeout(timer))

  function attach(node) {
    sub.popup.trigger = node
    return () => {
      if (sub.popup.trigger === node) sub.popup.trigger = null
    }
  }

  function soon() {
    if (sub.popup.open || timer) return
    if (openDelay <= 0) return sub.open(false)
    timer = setTimeout(() => {
      timer = null
      if (menu.popup.open) sub.open(false)
    }, openDelay)
  }
  function cancel() {
    clearTimeout(timer)
    timer = null
  }

  let own = $derived(
    mergeProps(
      {
        'aria-haspopup': 'menu',
        'aria-expanded': sub.popup.open,
        'aria-controls': sub.popup.open ? sub.popup.id : undefined,
        'data-state': sub.popup.state,
        // `BaseItem` ran first, so it is marked if the pointer isn't just passing.
        onpointermove: (event) => {
          if (!disabled && event.pointerType !== 'touch' && menu.roving.activeId === id) soon()
        },
        onpointerleave: cancel,
        onkeydown: (event) => {
          if (disabled || event.defaultPrevented) return
          if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') {
            event.preventDefault()
            menu.rest(true)
            if (sub.popup.open) sub.focusFirst()
            else sub.open(true)
          }
        },
      },
      rest,
    ),
  )
</script>

<BaseItem
  bind:ref
  {menu}
  {id}
  kind="sub-trigger"
  {disabled}
  {attach}
  {...own}
  closeOnSelect={false}
  choose={() => {
    cancel()
    if (!sub.popup.open) sub.open(false)
  }} />
