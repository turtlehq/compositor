<script>
  import { Cancel } from '../../bits/alert-dialog/index.js'
  import { buttonVariants } from '../button-variants.js'

  let { ref = $bindable(null), variant = 'outline', size = 'sm', class: className = '', ...rest } = $props()
</script>

<Cancel bind:ref {...rest} class={buttonVariants({ variant, size, class: className })} />
