<script>
  import { Cell } from '../../bits/pin-input/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), cell, class: className = '', ...rest } = $props()
</script>

<Cell
  bind:ref
  {cell}
  class={cn(
    'relative flex size-9 items-center justify-center rounded-md border text-sm text-foreground dark:bg-input/30',
    cell.isActive ? 'border-ring ring-2 ring-ring/50' : 'border-input',
    className,
  )}
  {...rest}>
  {#if cell.char !== null}
    <text>{cell.char}</text>
  {:else if cell.hasFakeCaret}
    <box class="h-4 w-px bg-foreground animate-pulse" />
  {/if}
</Cell>
