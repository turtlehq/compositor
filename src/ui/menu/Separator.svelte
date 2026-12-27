<script>
  import { Separator } from '../../bits/menu/parts.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Separator bind:ref class={cn('h-px w-full shrink-0 my-1 bg-border', className)} {...rest} />
