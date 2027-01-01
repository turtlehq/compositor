<script>
  import Input from '../Input.svelte'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), value = $bindable(''), class: className = '', ...rest } = $props()
</script>

<Input bind:ref bind:value class={cn('h-8', className)} {...rest} />
