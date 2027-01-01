<script>
  import Part from '../Part.svelte'
  import { flag } from '../context.js'
  import { mergeProps } from '../merge-props.js'
  import { pinInputContext } from './context.js'

  let { ref = $bindable(null), cell, child = undefined, children = undefined, ...rest } = $props()

  const root = pinInputContext.get()
  const attach = (node) => root.addCell(node, () => cell)

  let own = $derived(
    mergeProps(
      {
        'data-active': flag(cell.isActive),
        'data-inactive': flag(!cell.isActive),
        'data-pin-input-cell': '',
        onclick: root.focus,
      },
      rest,
    ),
  )
</script>

<Part bind:ref props={own} {attach} {child} {children} />
