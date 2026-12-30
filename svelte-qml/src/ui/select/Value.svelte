<script>
  import { Value } from '../../bits/select/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Value bind:ref class={cn('flex min-w-0 text-sm text-foreground truncate data-[placeholder]:text-muted-foreground', className)} {...rest} />
