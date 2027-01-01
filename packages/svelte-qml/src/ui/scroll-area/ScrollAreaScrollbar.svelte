<script>
  import { Scrollbar, Thumb } from '../../bits/scroll-area/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), orientation = 'vertical', class: className = '', children = undefined, ...rest } = $props()
</script>

<Scrollbar bind:ref {orientation} class={cn('p-0.5', orientation === 'horizontal' ? 'h-2.5' : 'w-2.5', className)} {...rest}>
  {@render children?.()}
  <Thumb class="rounded-full bg-border" />
</Scrollbar>
