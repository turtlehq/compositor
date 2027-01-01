<script>
  import { Root } from '../../bits/toggle-group/index.js'
  import { cn } from '../cn.js'
  import { uiToggleGroupContext } from './context.js'

  let {
    ref = $bindable(null),
    type,
    value = $bindable(),
    variant = 'default',
    size = 'default',
    class: className = '',
    ...rest
  } = $props()

  // svelte-ignore state_referenced_locally
  if (value === undefined) value = type === 'multiple' ? [] : ''

  uiToggleGroupContext.set({
    get variant() {
      return variant
    },
    get size() {
      return size
    },
  })
</script>

<Root bind:ref {type} bind:value {...rest} class={cn('flex items-center justify-center gap-1', className)} />

