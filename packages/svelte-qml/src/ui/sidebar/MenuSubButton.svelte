<script>
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    isActive = false,
    size = 'md',
    child = undefined,
    children = undefined,
    class: className = '',
    ...rest
  } = $props()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  let own = $derived({
    type: 'button',
    'data-active': String(isActive),
    ...rest,
    class: cn(
      'flex h-7 w-full min-w-0 items-center gap-2 overflow-hidden rounded-md px-2 text-sidebar-foreground',
      'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground',
      size === 'sm' ? 'text-xs' : 'text-sm',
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
