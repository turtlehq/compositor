<script>
  import { isFocusVisible } from '#platform'
  import { untrack } from 'svelte'
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { tooltipContext } from './tooltip.svelte.js'

  let {
    ref = $bindable(null),
    id = uniqueId('tooltip-trigger'),
    disabled = false,
    /** For the tooltip's children, when several triggers share it. */
    payload = undefined,
    tether = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  // svelte-ignore state_referenced_locally
  const around = tether ? null : tooltipContext.get()
  let tooltip = $derived(tether ? tether.root : around)
  let isDisabled = $derived(Boolean(disabled || tooltip?.option('disabled')))
  let isOpen = $derived(Boolean(tooltip?.popup.open && tooltip.activeId === id))
  // A press brings the focus too, and is no wish to see the tooltip.
  let pressed = false
  let touched = false

  function attach(node) {
    const mine = id
    return untrack(() => {
      const { triggers } = tether ?? around
      triggers.set(mine, { node, payload: () => payload })
      return () => {
        const owner = tether ? tether.root : around
        if (owner) owner.remove(mine)
        else triggers.delete(mine)
      }
    })
  }

  const closes = () => !tooltip.option('disableCloseOnTriggerClick')

  let own = $derived(
    mergeProps(
      {
        id,
        type: 'button',
        'aria-describedby': isOpen ? tooltip.popup.id : undefined,
        'data-state': isOpen ? tooltip.state : 'closed',
        'data-disabled': flag(isDisabled),
        'data-delay-duration': String(tooltip?.option('delayDuration') ?? 0),
        'data-tooltip-trigger': '',
        disabled: disabled || undefined,
        onpointerenter: (event) => {
          if (tooltip && !isDisabled && event.pointerType !== 'touch') tooltip.enter(id)
        },
        onpointerleave: (event) => {
          pressed = false
          if (!isDisabled) tooltip?.leave(id, event)
        },
        onpointerdown: (event) => {
          pressed = true
          touched = event.pointerType === 'touch'
          if (tooltip && closes()) tooltip.close()
        },
        onpointerup: () => (pressed = false),
        onfocus: () => {
          if (!tooltip || isDisabled || pressed || touched) return
          if (tooltip.option('ignoreNonKeyboardFocus') && !isFocusVisible(tooltip.triggers.get(id)?.node)) return
          tooltip.showFor(id, true)
        },
        onblur: () => {
          touched = false
          if (tooltip?.activeId === id) tooltip.close()
        },
        onclick: () => {
          if (tooltip && closes()) tooltip.close()
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} told={{ open: isOpen }} {child} {children} />
