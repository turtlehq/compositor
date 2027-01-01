<script>
  import { Corner, Root, Viewport } from '../../bits/scroll-area/index.js'
  import ScrollAreaScrollbar from './ScrollAreaScrollbar.svelte'

  let {
    ref = $bindable(null),
    viewportRef = $bindable(null),
    /** Which way it scrolls: 'vertical', 'horizontal' or 'both'. */
    orientation = 'vertical',
    scrollbarXClasses = '',
    scrollbarYClasses = '',
    children = undefined,
    ...rest
  } = $props()
</script>

<Root bind:ref {...rest}>
  <Viewport bind:ref={viewportRef}>{@render children?.()}</Viewport>
  {#if orientation !== 'horizontal'}
    <ScrollAreaScrollbar orientation="vertical" class={scrollbarYClasses} />
  {/if}
  {#if orientation !== 'vertical'}
    <ScrollAreaScrollbar orientation="horizontal" class={scrollbarXClasses} />
  {/if}
  <Corner />
</Root>
