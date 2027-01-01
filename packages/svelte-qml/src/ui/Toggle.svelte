<script>
  import { Root } from '../bits/toggle/index.js'
  import { toggleVariants } from './toggle-variants.js'

  let {
    ref = $bindable(null),
    pressed = $bindable(false),
    variant = 'default',
    size = 'default',
    class: className = '',
    ...rest
  } = $props()
</script>

<Root bind:ref bind:pressed {...rest} class={toggleVariants({ variant, size, class: className })} />

