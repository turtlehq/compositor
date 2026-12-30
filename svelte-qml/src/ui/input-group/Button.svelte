<script>
  import Button from '../Button.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), variant = 'ghost', size = 'sm', class: className = '', ...rest } = $props()
</script>

<Button bind:ref {variant} {size} {...rest} class={cn('h-7 px-2 text-xs', className)} />

