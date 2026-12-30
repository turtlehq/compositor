<script>
  import { Root } from '../../bits/pin-input/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), value = $bindable(''), disabled = false, class: className = '', ...rest } = $props()
</script>

<Root bind:ref bind:value {disabled} class={cn('flex items-center gap-2', disabled && 'opacity-50', className)} {...rest} />
