<script>
  import { Root } from '../bits/button/index.js'
  import { buttonVariants } from './button-variants.js'

  let { ref = $bindable(null), variant = 'default', size = 'default', class: className = '', ...rest } = $props()
</script>

<Root bind:ref {...rest} class={buttonVariants({ variant, size, class: className })} />
