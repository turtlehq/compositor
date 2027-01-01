<script>
  import Part from '../Part.svelte'
  import { flag, uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { toolbarContext } from './context.js'

  let { ref = $bindable(null), disabled = false, child = undefined, children = undefined, ...rest } = $props()

  const toolbar = toolbarContext.get()
  const id = uniqueId('toolbar-button')
  const attach = toolbar.roving.item(() => id, { disabled: () => disabled })

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        disabled,
        'data-disabled': flag(disabled),
        'data-orientation': toolbar.orientation,
        'data-toolbar-button': '',
        'data-toolbar-item': '',
        tabindex: disabled || toolbar.roving.activeId !== id ? -1 : 0,
        onfocus: () => {
          toolbar.roving.activeId = id
        },
        onkeydown: (event) => toolbar.roving.handleKeyDown(event),
      },
      rest,
    ),
  )
</script>

<Part as="button" bind:ref props={own} {attach} {child} {children} />
