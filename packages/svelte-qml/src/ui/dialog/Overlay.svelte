<script>
  import { Overlay } from '../../bits/dialog/index.js'
  import { cn } from '../cn.js'
  import { OVERLAY } from './classes.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Overlay bind:ref class={cn(OVERLAY, className)} {...rest} />
