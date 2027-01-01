<script>
  // A box with classes of its own, which `class` adds to or changes.
  import { bindRefAttach } from '../bits/bind-ref.js'
  import { cn } from './cn.js'

  let { ref = $bindable(null), base = '', class: className = '', children = undefined, ...rest } = $props()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )
</script>

<box {@attach attachRef} {...rest} class={cn(base, className)}>
  {@render children?.()}
</box>
