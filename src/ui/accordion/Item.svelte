<script>
  import { Item } from '../../bits/accordion/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Item bind:ref {...rest} class={cn('flex flex-col border-b border-border', className)} />

