<script>
  import { Root } from '../../bits/avatar/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), loadingStatus = $bindable('loading'), class: className = '', ...rest } = $props()
</script>

<Root
  bind:ref
  bind:loadingStatus
  {...rest}
  class={cn('relative flex size-8 shrink-0 overflow-hidden rounded-full', className)} />

