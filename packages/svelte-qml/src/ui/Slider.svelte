<script>
  import { Range, Root, Thumb } from '../bits/slider/index.js'
  import { cn } from './cn.js'

  let {
    ref = $bindable(null),
    value = $bindable(),
    /** 'single' for a number, 'multiple' for a list of them. */
    type = Array.isArray(value) ? 'multiple' : 'single',
    orientation = 'horizontal',
    'aria-label': label = undefined,
    class: className = '',
    ...rest
  } = $props()

  let upright = $derived(orientation === 'vertical')
</script>

<Root
  bind:ref
  bind:value
  {type}
  {orientation}
  class={cn('relative flex items-center select-none cursor-pointer data-[disabled]:opacity-50', upright ? 'flex-col h-44 w-4 justify-center' : 'w-full h-4', className)}
  {...rest}>
  {#snippet children({ thumbs })}
    <box class={['relative rounded-full bg-muted overflow-hidden', upright ? 'w-1.5 h-full' : 'w-full h-1.5']}>
      <Range class={['rounded-full bg-primary', upright ? 'w-full' : 'h-full']} />
    </box>
    {#each thumbs as index (index)}
      <Thumb {index} aria-label={label} class="size-4 shrink-0 rounded-full bg-background border border-primary shadow-sm" />
    {/each}
  {/snippet}
</Root>
