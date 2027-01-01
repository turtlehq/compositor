<script>
  import { Item } from '../../bits/select/index.js'
  import { cn } from '../cn.js'
  import { ITEM } from '../menu/classes.js'

  let { ref = $bindable(null), value, label = '', class: className = '', children: inner = undefined, ...rest } = $props()
</script>

<Item bind:ref {value} {label} class={cn(ITEM, 'data-[disabled]:opacity-40', className)} {...rest}>
  {#snippet children({ selected, highlighted })}
    {#if inner}{@render inner({ selected, highlighted })}{:else}<text>{label || value}</text>{/if}
    <box class="flex-1" />
    <icon name="check" class={['size-3.5 shrink-0', !selected && 'opacity-0']} />
  {/snippet}
</Item>
