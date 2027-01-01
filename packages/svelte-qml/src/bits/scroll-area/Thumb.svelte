<script>
  import Part from '../Part.svelte'
  import { scrollbarContext } from './scroll-area.svelte.js'

  let { ref = $bindable(null), forceMount = false, child = undefined, children = undefined, class: className = '', ...rest } = $props()

  const bar = scrollbarContext.get()

  let own = $derived({
    'data-state': bar.overflowing ? 'visible' : 'hidden',
    'data-scroll-area-thumb': '',
    [`data-scroll-area-thumb-${bar.vertical ? 'y' : 'x'}`]: '',
    ...rest,
    ...bar.thumb,
    class: ['absolute', className],
  })
</script>

{#if forceMount || bar.overflowing}
  <Part bind:ref props={own} {child} {children} />
{/if}
