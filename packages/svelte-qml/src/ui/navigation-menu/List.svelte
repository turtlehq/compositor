<script>
  import { List } from '../../bits/navigation-menu/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<List bind:ref class={cn('flex items-center gap-1', className)} {...rest} />
