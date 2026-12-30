<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { tabsContext } from './context.js'

  let { ref = $bindable(null), child = undefined, children = undefined, ...rest } = $props()

  const tabs = tabsContext.get()
  let own = $derived({
    role: 'tablist',
    'aria-orientation': tabs.orientation,
    'data-orientation': tabs.orientation,
    'data-disabled': flag(tabs.disabled),
    'data-tabs-list': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
