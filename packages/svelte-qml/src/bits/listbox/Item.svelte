<script>
  import { untrack } from 'svelte'
  import { textOf } from '#platform'
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { listboxContext } from './listbox.svelte.js'

  let {
    ref = $bindable(null),
    id = uniqueId('option'),
    value,
    label = '',
    disabled = false,
    onHighlight = undefined,
    onUnhighlight = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  const list = listboxContext.get()
  let self = $derived(id)
  let isDisabled = $derived(Boolean(disabled || list.props.disabled))
  let selected = $derived(list.has(value))
  let highlighted = $derived(list.activeId === self)

  function attach(node) {
    const mine = self
    const offRoving = list.roving.item(() => mine, { disabled: () => isDisabled, label: () => label || textOf(node) })(node)
    const off = untrack(() => list.add(mine, node, { value: () => value, label: () => label, disabled: () => isDisabled }))
    return () => {
      offRoving()
      off()
    }
  }

  let was = false
  $effect(() => {
    if (highlighted === was) return
    was = highlighted
    untrack(() => (highlighted ? onHighlight : onUnhighlight)?.())
  })

  let own = $derived(
    mergeProps(
      {
        id,
        role: 'option',
        'aria-selected': selected,
        'aria-disabled': isDisabled ? true : undefined,
        'data-value': value,
        'data-label': label || undefined,
        'data-disabled': flag(isDisabled),
        'data-highlighted': flag(highlighted),
        'data-selected': flag(selected),
        [`data-${list.name}-item`]: '',
        onpointermove: (event) => {
          if (!isDisabled) list.point(id, event)
        },
        onclick: () => list.choose(id),
      },
      rest,
    ),
  )
</script>

<Part bind:ref props={own} {attach} told={{ selected, highlighted }} {child} {children} />
