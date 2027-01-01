<script>
  import { Root } from '../../bits/menubar/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), value = $bindable(''), class: className = '', ...rest } = $props()
</script>

<Root bind:ref bind:value class={cn('flex items-center gap-1 h-9 p-1 rounded-md border border-border bg-background', className)} {...rest} />
