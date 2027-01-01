<script>
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { cn } from '../cn.js'
  import { getMenuItem } from './context.svelte.js'

  let {
    ref = $bindable(null),
    showOnHover = false,
    child = undefined,
    children = undefined,
    class: className = '',
    ...rest
  } = $props()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  const item = getMenuItem()
  // The button beside it leaves room for this one.
  $effect(() => item?.addAction())

  let own = $derived({
    type: 'button',
    ...rest,
    class: cn(
      'absolute right-1 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-sidebar-foreground hover:bg-sidebar-border/60 hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:hidden',
      // Without a mouse there is no hover, so on a small screen it always shows.
      showOnHover && 'md:opacity-0 group-hover/menu-item:opacity-100 focus:opacity-100 data-[state=open]:opacity-100',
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
