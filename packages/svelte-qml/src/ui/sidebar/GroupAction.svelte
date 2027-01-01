<script>
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { cn } from '../cn.js'

  let { ref = $bindable(null), child = undefined, children = undefined, class: className = '', ...rest } = $props()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  let own = $derived({
    type: 'button',
    ...rest,
    class: cn(
      'absolute right-3 top-3.5 flex size-5 items-center justify-center rounded-md text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:hidden',
      className,
    ),
  })
</script>

{#if child}
  {@render child({ props: own, attachRef })}
{:else}
  <button {@attach attachRef} {...own}>
    {@render children?.()}
  </button>
{/if}
