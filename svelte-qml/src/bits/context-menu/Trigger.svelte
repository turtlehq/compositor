<script>
  // An area with a menu of its own: on a right click, or a finger held down on it.
  import { getActiveNode, pointOf } from '#platform'
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { menuContext } from '../menu/menu.svelte.js'

  let { ref = $bindable(null), disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const HOLD_MS = 700
  const menu = menuContext.get()
  const { popup } = menu
  let timer
  const letGo = () => clearTimeout(timer)
  $effect(() => letGo)

  function openAt(event) {
    letGo()
    if (!popup.open) menu.before = getActiveNode()
    popup.anchor = { ...pointOf(event), width: 0, height: 0 }
    menu.open(false)
  }

  let props = $derived(
    mergeProps(
      {
        'data-state': popup.state,
        'data-disabled': flag(disabled),
        'data-context-menu-trigger': '',
        oncontextmenu: (event) => {
          if (disabled) return
          event.preventDefault()
          openAt(event)
        },
        // iOS has no such event. Qt sends it for a held finger by itself.
        onpointerdown: (event) => {
          if (disabled || event.pointerType !== 'touch') return
          letGo()
          timer = setTimeout(() => openAt(event), HOLD_MS)
        },
        onpointermove: (event) => {
          if (event.pointerType === 'touch') letGo()
        },
        onpointerup: letGo,
        onpointercancel: letGo,
      },
      rest,
    ),
  )
</script>

<Part bind:ref {props} told={{ open: popup.open }} {child} {children} />
