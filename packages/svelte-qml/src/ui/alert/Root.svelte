<script>
  import Part from '../Part.svelte'
  import { alertVariants } from './variants.js'

  let { ref = $bindable(null), variant = 'default', class: className = '', ...rest } = $props()
</script>

<Part bind:ref role="alert" base={alertVariants({ variant })} class={className} {...rest} />

