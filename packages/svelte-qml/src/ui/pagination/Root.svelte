<script>
  import { Root } from '../../bits/pagination/index.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), count = 0, perPage = 10, page = $bindable(1), class: className = '', ...rest } = $props()
</script>

<Root
  bind:ref
  bind:page
  {count}
  {perPage}
  role="navigation"
  aria-label="pagination"
  class={cn('flex w-full justify-center', className)}
  {...rest} />
