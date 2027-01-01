<script>
  import { Root } from '../../bits/radio-group/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), value = $bindable(''), class: className = '', ...rest } = $props()
</script>

<Root bind:ref bind:value {...rest} class={cn('flex flex-col gap-2', className)} />

