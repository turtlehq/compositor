<script>
  import Button from '../Button.svelte'
  import { messageScrollerContext } from './context.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()

  const scroller = messageScrollerContext.get()
  let visible = $derived(scroller.jumpVisible)
</script>

{#if visible}
  <Button
    bind:ref
    variant="outline"
    size="sm"
    class={cn('absolute bottom-3 left-1/2 -translate-x-1/2 shadow-md z-10', className)}
    aria-label="Scroll to latest"
    onclick={() => scroller.scrollToEnd()}
    {...rest}>
    <icon name="arrow-down" class="size-3.5" />
    <text class="text-xs">Latest</text>
  </Button>
{/if}