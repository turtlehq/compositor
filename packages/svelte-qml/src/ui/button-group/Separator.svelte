<script>
  import Separator from '../Separator.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), orientation = 'vertical', class: className = '', ...rest } = $props()
</script>

<Separator bind:ref {orientation} {...rest} class={cn('bg-input self-stretch', className)} />

