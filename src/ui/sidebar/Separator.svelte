<script>
  import Separator from '../Separator.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Separator bind:ref class={cn('bg-sidebar-border', className)} {...rest} />
