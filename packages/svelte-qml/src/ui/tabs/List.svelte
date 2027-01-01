<script>
  import { List } from '../../bits/tabs/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<List bind:ref {...rest} class={cn('flex items-center gap-1 p-1 rounded-lg bg-muted border border-border', className)} />
