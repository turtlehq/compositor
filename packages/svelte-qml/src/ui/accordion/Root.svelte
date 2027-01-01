<script>
  import { Root } from '../../bits/accordion/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), type, value = $bindable(), class: className = '', ...rest } = $props()

  // svelte-ignore state_referenced_locally
  if (value === undefined) value = type === 'multiple' ? [] : ''
</script>

<Root bind:ref {type} bind:value {...rest} class={cn('flex flex-col w-full', className)} />

