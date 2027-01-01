<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { tabsContext } from './context.js'

  let { ref = $bindable(null), value, disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const tabs = tabsContext.get()
  let isDisabled = $derived(Boolean(disabled || tabs.disabled))
  let active = $derived(tabs.value === value)

  const attach = tabs.roving.item(() => value, { disabled: () => isDisabled })

  let own = $derived(
    mergeProps(
      {
        id: tabs.triggerId(value),
        type: 'button',
        role: 'tab',
        'aria-selected': active,
        'aria-controls': tabs.contentId(value),
        'data-state': active ? 'active' : 'inactive',
        'data-value': value,
        'data-orientation': tabs.orientation,
        'data-disabled': flag(isDisabled),
        'data-tabs-trigger': '',
        tabindex: isDisabled || tabs.roving.activeId !== value ? -1 : 0,
        disabled: isDisabled,
        onclick: () => {
          if (isDisabled) return
          tabs.roving.activeId = value
          tabs.open(value)
        },
        onkeydown: (event) => tabs.roving.handleKeyDown(event),
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} {child} {children} />
