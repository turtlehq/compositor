<script>
  import { Root } from '../bits/checkbox/index.js'
  import { cn } from './cn.js'

  let {
    ref = $bindable(null),
    checked = $bindable(false),
    indeterminate = $bindable(false),
    class: className = '',
    ...rest
  } = $props()
</script>

<Root
  bind:ref
  bind:checked
  bind:indeterminate
  {...rest}
  class={cn(
    'flex items-center justify-center size-4 shrink-0 rounded border transition-colors duration-150 data-[state=checked]:bg-primary data-[state=checked]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:border-primary data-[state=unchecked]:bg-background data-[state=unchecked]:border-input disabled:opacity-40',
    className,
  )}>
  {#snippet children({ checked, indeterminate })}
    {#if indeterminate}
      <icon name="minus" class="size-3 text-primary-foreground" />
    {:else if checked}
      <icon name="check" class="size-3 text-primary-foreground" />
    {/if}
  {/snippet}
</Root>
