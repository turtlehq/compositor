<script>
  import { RadioItem } from '../../bits/menu/parts.js'
  import { cn } from '../cn.js'
  import { ITEM } from './classes.js'

  let { ref = $bindable(null), class: className = '', children: inner = undefined, ...rest } = $props()
</script>

<RadioItem bind:ref class={cn(ITEM, className)} {...rest}>
  {#snippet children({ checked })}
    <box class="flex items-center justify-center size-3.5 shrink-0">
      {#if checked}<box class="size-1.5 rounded-full bg-foreground" />{/if}
    </box>
    {@render inner?.({ checked })}
  {/snippet}
</RadioItem>
