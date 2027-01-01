<script>
  import Separator from '../Separator.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Separator bind:ref {...rest} class={cn('my-0', className)} />

