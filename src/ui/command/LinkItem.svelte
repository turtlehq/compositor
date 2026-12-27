<script>
  import { LinkItem } from '../../bits/command/index.js'
  import { cn } from '../cn.js'
  import { ITEM } from './classes.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<LinkItem bind:ref class={cn(ITEM, className)} {...rest} />
