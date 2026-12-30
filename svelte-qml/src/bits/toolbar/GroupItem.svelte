<script>
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { toolbarContext, toolbarGroupContext } from './context.js'

  let { ref = $bindable(null), value, disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const toolbar = toolbarContext.get()
  const group = toolbarGroupContext.get()
  const id = uniqueId('toolbar-item')
  let isDisabled = $derived(Boolean(disabled || group.disabled))
  let on = $derived(group.isOn(value))
  const attach = toolbar.roving.item(() => id, { disabled: () => isDisabled })

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        role: group.type === 'single' ? 'radio' : undefined,
        'aria-checked': group.type === 'single' ? on : undefined,
        'aria-pressed': group.type === 'single' ? undefined : on,
        'data-state': on ? 'on' : 'off',
        'data-value': value,
        'data-orientation': toolbar.orientation,
        'data-disabled': flag(isDisabled),
        'data-toolbar-item': '',
        'data-toolbar-group-item': '',
        tabindex: isDisabled || toolbar.roving.activeId !== id ? -1 : 0,
        disabled: isDisabled,
        onclick: () => {
          if (isDisabled) return
          toolbar.roving.activeId = id
          group.toggle(value)
        },
        onfocus: () => {
          toolbar.roving.activeId = id
        },
        onkeydown: (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            if (!isDisabled) group.toggle(value)
            return
          }
          toolbar.roving.handleKeyDown(event)
        },
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} told={{ pressed: on }} {child} {children} />
