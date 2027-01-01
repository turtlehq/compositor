<script>
  import { Description } from '../../bits/alert-dialog/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Description bind:ref class={cn('text-xs text-muted-foreground leading-relaxed w-full', className)} {...rest} />
