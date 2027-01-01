<script>
  import { Root } from '../../bits/collapsible/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), open = $bindable(false), class: className = '', ...rest } = $props()
</script>

<Root bind:ref bind:open {...rest} class={cn('flex flex-col', className)} />

