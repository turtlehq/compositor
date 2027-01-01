<script>
  import { Title } from '../../bits/alert-dialog/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Title bind:ref class={cn('text-sm font-semibold text-popover-foreground w-full', className)} {...rest} />
