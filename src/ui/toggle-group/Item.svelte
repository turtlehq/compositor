<script>
  import { Item } from '../../bits/toggle-group/index.js'
  import { toggleVariants } from '../toggle-variants.js'
  import { uiToggleGroupContext } from './context.js'

  let {
    ref = $bindable(null),
    value,
    variant = undefined,
    size = undefined,
    class: className = '',
    ...rest
  } = $props()

  const ctx = uiToggleGroupContext.find()
</script>

<Item
  bind:ref
  {value}
  {...rest}
  class={toggleVariants({
    variant: variant ?? ctx?.variant ?? 'default',
    size: size ?? ctx?.size ?? 'default',
    class: className,
  })} />

