<script>
  import { SubTrigger } from '../../bits/menu/parts.js'
  import { cn } from '../cn.js'
  import { ITEM } from './classes.js'

  let { ref = $bindable(null), inset = false, class: className = '', children: inner = undefined, ...rest } = $props()
</script>

<SubTrigger bind:ref data-inset={inset ? '' : undefined} class={cn(ITEM, className)} {...rest}>
  {@render inner?.()}
  <box class="flex-1" />
  <icon name="chevron-right" class="size-3.5 shrink-0" />
</SubTrigger>
