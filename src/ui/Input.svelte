<script>
  import { bindRefAttach } from '../bits/bind-ref.js'
  import { cn } from './cn.js'

  let { ref = $bindable(null), value = $bindable(''), oninput = undefined, class: className = '', ...rest } = $props()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )
</script>

<input
  {@attach attachRef}
  {...rest}
  {value}
  class={cn(
    'h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder-muted-foreground transition-colors duration-150 focus:border-ring disabled:opacity-50',
    className,
  )}
  oninput={(event) => {
    value = event.target.value
    oninput?.(event)
  }} />
