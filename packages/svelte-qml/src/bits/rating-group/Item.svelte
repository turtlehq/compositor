<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { ratingGroupContext } from './context.js'

  let { ref = $bindable(null), index, disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const root = ratingGroupContext.get()
  let node = $state.raw(null)
  let isDisabled = $derived(Boolean(disabled || root.disabled))
  let itemValue = $derived(index + 1)
  let state = $derived(
    root.shown >= itemValue ? 'active' : root.allowHalf && root.shown >= itemValue - 0.5 ? 'partial' : 'inactive',
  )

  function attach(el) {
    node = el
    return () => {
      if (node === el) node = null
    }
  }

  let own = $derived(
    mergeProps(
      {
        role: 'presentation',
        'data-value': itemValue,
        'data-orientation': root.orientation,
        'data-disabled': flag(isDisabled),
        'data-readonly': flag(root.readonly),
        'data-state': state,
        'data-rating-group-item': '',
        onclick: (event) => {
          if (isDisabled || root.readonly) return
          const next = root.ratingFromPointer(index, event, node)
          if (index === 0 && root.min === 0 && root.value > 0 && next === root.value) root.setValue(0)
          else root.setValue(next)
          root.focusRoot()
        },
        onpointermove: (event) => {
          if (isDisabled || root.readonly || !root.hoverPreview) return
          if (event.pointerType === 'touch') return
          root.setHover(root.ratingFromPointer(index, event, node))
        },
      },
      rest,
    ),
  )
</script>

<Part bind:ref props={own} {attach} told={{ state }} {child} {children} />
