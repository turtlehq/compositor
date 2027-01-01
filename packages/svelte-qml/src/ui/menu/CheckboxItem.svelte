<script>
  import { CheckboxItem } from '../../bits/menu/parts.js'
  import { cn } from '../cn.js'
  import { ITEM } from './classes.js'

  let {
    ref = $bindable(null),
    checked = $bindable(false),
    indeterminate = $bindable(false),
    class: className = '',
    children: inner = undefined,
    ...rest
  } = $props()
</script>

<CheckboxItem bind:ref bind:checked bind:indeterminate class={cn(ITEM, className)} {...rest}>
  {#snippet children({ checked, indeterminate })}
    <icon name={indeterminate ? 'minus' : 'check'} class={['size-3.5 shrink-0', !checked && !indeterminate && 'opacity-0']} />
    {@render inner?.({ checked, indeterminate })}
  {/snippet}
</CheckboxItem>
