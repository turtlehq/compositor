<script>
  // The part that scrolls.
  import { onScroll } from '#platform'
  import Part from '../Part.svelte'
  import { listboxContext } from './listbox.svelte.js'

  let { ref = $bindable(null), class: className = '', child = undefined, children = undefined, ...rest } = $props()

  const list = listboxContext.get()
  function attach(node) {
    list.viewport = node
    const read = () => {
      if (list.viewport === node) list.readScroll()
    }
    const off = onScroll(node, read)
    queueMicrotask(read)
    return () => {
      off()
      if (list.viewport === node) list.viewport = null
    }
  }

  let own = $derived({
    role: 'presentation',
    [`data-${list.name}-viewport`]: '',
    ...rest,
    class: ['relative flex-1 min-h-0 overflow-y-auto scrollbar-none', className],
  })
</script>

<Part bind:ref props={own} {attach} {child} {children} />
