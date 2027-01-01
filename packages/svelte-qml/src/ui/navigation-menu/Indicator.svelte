<script>
  import { Indicator } from '../../bits/navigation-menu/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Indicator bind:ref class={cn('top-9 h-0.5 rounded-full bg-primary', className)} {...rest} />
