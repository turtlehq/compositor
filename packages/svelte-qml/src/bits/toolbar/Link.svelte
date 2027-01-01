<script>
  import { openUrl } from '#platform'
  import Part from '../Part.svelte'
  import { uniqueId } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { toolbarContext } from './context.js'

  let { ref = $bindable(null), href = undefined, child = undefined, children = undefined, ...rest } = $props()

  const toolbar = toolbarContext.get()
  const id = uniqueId('toolbar-link')
  const attach = toolbar.roving.item(() => id)

  let own = $derived(
    mergeProps(
      {
        type: 'button',
        role: 'link',
        'data-orientation': toolbar.orientation,
        'data-toolbar-link': '',
        'data-toolbar-item': '',
        tabindex: toolbar.roving.activeId !== id ? -1 : 0,
        onclick: () => {
          if (href) openUrl(href)
        },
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
