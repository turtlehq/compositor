<script>
  import Label from '../Label.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Label bind:ref {...rest} class={cn('w-fit leading-snug', className)} />

