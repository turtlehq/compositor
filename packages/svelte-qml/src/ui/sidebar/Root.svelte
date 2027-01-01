<script>
  import { Presence } from '../../bits/behaviors/presence.svelte.js'
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import * as Sheet from '../sheet/index.js'
  import { cn } from '../cn.js'
  import { useSidebar } from './context.svelte.js'

  let {
    ref = $bindable(null),
    side = 'left',
    variant = 'sidebar',
    collapsible = 'offcanvas',
    label = 'Sidebar',
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  const sidebar = useSidebar()
  const config = sidebar.props

  $effect.pre(() => {
    sidebar.variant = variant
    sidebar.side = side
  })

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )

  let collapsed = $derived(collapsible !== 'none' && !sidebar.open)
  let away = $derived(collapsed && collapsible === 'offcanvas')
  let floats = $derived(variant !== 'sidebar')
  // Room for the padding around a floating sidebar.
  let width = $derived(collapsed && collapsible === 'icon' ? config.iconWidth + (floats ? 16 : 0) : config.width)

  // Once it has slid out of view, Tab and screen readers must skip it.
  const presence = new Presence(true, 200)
  $effect(() => {
    if (presence.mounted !== !away || presence.endingStyle) presence.setPresent(!away)
  })
  $effect(() => () => presence.destroy())

  const LEFT = { gone: '-translate-x-full', edge: 'left-0', border: 'border-r', safe: 'pl-safe' }
  const RIGHT = { gone: 'translate-x-full', edge: 'right-0', border: 'border-l', safe: 'pr-safe' }
  let at = $derived(side === 'left' ? LEFT : RIGHT)
</script>

{#if sidebar.isMobile && collapsible !== 'none'}
  <Sheet.Root bind:open={() => sidebar.openMobile, sidebar.setOpenMobile}>
    <Sheet.Content
      bind:ref
      {side}
      showCloseButton={false}
      aria-label={label}
      class={cn('bg-sidebar border-sidebar-border', `w-[${config.mobileWidth}px]`, className)}>
      {@render children?.()}
    </Sheet.Content>
  </Sheet.Root>
{:else}
  <!-- Keeps the place beside the page. The panel in it slides. -->
  <box
    class={['group relative h-full shrink-0', side === 'right' && 'order-last', `w-[${away ? 0 : width}px]`]}
    data-state={sidebar.state}
    data-collapsible={collapsed ? collapsible : ''}
    data-variant={variant}
    data-side={side}>
    <box
      {@attach attachRef}
      role="complementary"
      aria-label={label}
      {...rest}
      class={cn(
        'absolute inset-y-0 z-10 flex flex-col motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out',
        `w-[${width}px]`,
        at.edge,
        away && at.gone,
        away && !presence.mounted && 'invisible',
        floats && 'p-2',
      )}>
      <box
        class={cn(
          'flex h-full min-h-0 w-full flex-col bg-sidebar border-sidebar-border pt-safe pb-safe',
          at.safe,
          variant === 'sidebar' && at.border,
          variant === 'floating' && 'rounded-lg border shadow-sm',
          className,
        )}>
        {@render children?.()}
      </box>
    </box>
  </box>
{/if}
