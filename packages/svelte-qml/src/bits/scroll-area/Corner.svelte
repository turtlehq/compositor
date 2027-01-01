<script>
  import { untrack } from 'svelte'
  import Part from '../Part.svelte'
  import { scrollAreaContext } from './scroll-area.svelte.js'

  let { ref = $bindable(null), child = undefined, children = undefined, class: className = '', ...rest } = $props()

  const area = scrollAreaContext.get()
  $effect(() => {
    untrack(() => (area.hasCorner = true))
    return () => (area.hasCorner = false)
  })

  let own = $derived({
    'data-scroll-area-corner': '',
    ...rest,
    ...area.corner,
    class: ['absolute right-0 bottom-0', className],
  })
</script>

{#if area.corner}
  <Part bind:ref props={own} {child} {children} />
{/if}
