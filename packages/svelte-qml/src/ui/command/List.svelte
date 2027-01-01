<script>
  import { List } from '../../bits/command/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<List bind:ref class={cn('max-h-[300px] overflow-x-hidden overflow-y-auto', className)} {...rest} />
