<script>
  import { cn } from '../cn.js'

  let { class: className = '', ...rest } = $props()
</script>

<box role="separator" class={cn('h-px w-full shrink-0 my-1 bg-border', className)} {...rest} />
