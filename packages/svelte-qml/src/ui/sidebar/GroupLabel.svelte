<script>
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), child = undefined, children = undefined, class: className = '', ...rest } = $props()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  let own = $derived({
    ...rest,
    class: cn(
      'flex h-8 w-full shrink-0 items-center gap-2 rounded-md px-2 text-xs font-medium text-sidebar-foreground/70 group-data-[collapsible=icon]:hidden',
      className,
    ),
  })
</script>

{#if child}
  {@render child({ props: own, attachRef })}
{:else}
  <box {@attach attachRef} {...own}>
    {@render children?.()}
  </box>
{/if}
