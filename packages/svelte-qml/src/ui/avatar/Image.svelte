<script>
  import { Image } from '../../bits/avatar/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Image bind:ref {...rest} class={cn('size-full object-cover', className)} />

