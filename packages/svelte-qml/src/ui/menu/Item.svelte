<script>
  import { Item } from '../../bits/menu/parts.js'
  import { cn } from '../cn.js'
  import { ITEM } from './classes.js'

  let { ref = $bindable(null), variant = 'default', inset = false, class: className = '', ...rest } = $props()
</script>

<Item bind:ref data-variant={variant} data-inset={inset ? '' : undefined} class={cn(ITEM, className)} {...rest} />
