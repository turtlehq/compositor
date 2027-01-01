<script>
  import { Separator } from '../../bits/command/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Separator bind:ref class={cn('h-px w-full bg-border', className)} {...rest} />
