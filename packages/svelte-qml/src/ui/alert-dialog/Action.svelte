<script>
  import { Action } from '../../bits/alert-dialog/index.js'
  import { buttonVariants } from '../button-variants.js'

  let { ref = $bindable(null), variant = 'default', size = 'sm', class: className = '', ...rest } = $props()
</script>

<Action bind:ref {...rest} class={buttonVariants({ variant, size, class: className })} />
