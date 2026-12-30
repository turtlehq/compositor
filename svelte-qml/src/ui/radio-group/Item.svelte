<script>
  import { Item } from '../../bits/radio-group/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), value, class: className = '', ...rest } = $props()
</script>

<Item
  bind:ref
  {value}
  {...rest}
  class={cn(
    'flex items-center justify-center size-4 shrink-0 rounded-full border border-input bg-background transition-colors duration-150 data-[state=checked]:border-primary disabled:opacity-50',
    className,
  )}>
  {#snippet children({ checked })}
    {#if checked}
      <box class="size-2 rounded-full bg-primary" />
    {/if}
  {/snippet}
</Item>

