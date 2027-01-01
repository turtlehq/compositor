<script>
  import Part from '../Part.svelte'
  import { uniqueId } from '../context.js'
  import { RovingFocus } from '../behaviors/roving-focus.svelte.js'
  import { tabsContext } from './context.js'

  let {
    ref = $bindable(null),
    value = $bindable(''),
    /** 'automatic' opens a tab when an arrow key reaches it, 'manual' on Enter or Space. */
    activationMode = 'automatic',
    disabled = false,
    loop = true,
    orientation = 'horizontal',
    onValueChange = undefined,
    child = undefined,
    children = undefined,
    ...rest
  } = $props()

  function open(tab) {
    if (disabled || value === tab) return
    value = tab
    onValueChange?.(tab)
  }

  const roving = new RovingFocus({
    typeahead: false,
    orientation: () => orientation,
    loop: () => loop,
    onActivate: (tab) => {
      if (activationMode === 'automatic') open(tab)
    },
  })
  $effect(() => {
    if (value) roving.activeId = value
  })

  const id = uniqueId('tabs')
  tabsContext.set({
    roving,
    open,
    triggerId: (tab) => `${id}-tab-${tab}`,
    contentId: (tab) => `${id}-content-${tab}`,
    get value() {
      return value
    },
    get disabled() {
      return disabled
    },
    get orientation() {
      return orientation
    },
  })

  let own = $derived({ 'data-orientation': orientation, 'data-tabs-root': '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
