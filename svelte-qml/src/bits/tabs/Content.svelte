<script>
  // Stays in place while another tab is open, hidden, so what was typed in it is kept.
  import Part from '../Part.svelte'
  import { tabsContext } from './context.js'

  let { ref = $bindable(null), value, class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const tabs = tabsContext.get()
  let active = $derived(tabs.value === value)
  let own = $derived({
    id: tabs.contentId(value),
    role: 'tabpanel',
    'aria-labelledby': tabs.triggerId(value),
    'data-state': active ? 'active' : 'inactive',
    'data-value': value,
    'data-orientation': tabs.orientation,
    'data-tabs-content': '',
    ...rest,
    class: [className, !active && 'hidden'],
  })
</script>

<Part bind:ref props={own} {child} {children} />
