<script>
  import { Content } from '../../bits/collapsible/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()
</script>

<Content bind:ref {...rest} class={cn('flex flex-col', className)} />

