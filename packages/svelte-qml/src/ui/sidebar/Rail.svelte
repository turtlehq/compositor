<script>
  // The sidebar's edge. A click on it opens or closes the sidebar.
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import { cn } from '../cn.js'
  import { useSidebar } from './context.svelte.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()

  const sidebar = useSidebar()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )
</script>

{#if !sidebar.isMobile}
  <button
    {@attach attachRef}
    type="button"
    aria-label="Toggle sidebar"
    tabindex={-1}
    {...rest}
    class={cn(
      'group/rail absolute inset-y-0 z-20 flex w-4 justify-center',
      sidebar.side === 'left' ? '-right-2' : '-left-2',
      className,
    )}
    onclick={sidebar.toggle}>
    <box class="h-full w-0.5 group-hover/rail:bg-sidebar-border"></box>
  </button>
{/if}
