<script>
  import { Item } from '../../bits/command/index.js'
  import { cn } from '../cn.js'
  import { ITEM } from './classes.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Item bind:ref class={cn(ITEM, className)} {...rest} />
