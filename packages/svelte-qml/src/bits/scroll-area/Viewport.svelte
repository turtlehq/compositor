<script>
  import Part from '../Part.svelte'
  import { scrollAreaContext } from './scroll-area.svelte.js'

  let { ref = $bindable(null), children = undefined, class: className = '', ...rest } = $props()

  const area = scrollAreaContext.get()
  const attach = (node) => area.bindViewport(node)
  const attachContent = (node) => area.bindContent(node)

  // Without a bar for it, what is too wide is cut off, and text wraps.
  let own = $derived({
    'data-scroll-area-viewport': '',
    ...rest,
    class: ['w-full h-full scrollbar-none', area.x ? 'overflow-auto' : 'overflow-y-auto overflow-x-hidden', className],
  })
</script>

<Part bind:ref props={own} {attach}>
  <box data-scroll-area-content="" class={area.x ? 'min-w-fit' : ''} {@attach attachContent}>
    {@render children?.()}
  </box>
</Part>
