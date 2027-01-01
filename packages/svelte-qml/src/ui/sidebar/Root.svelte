<script>
  import { pointOf, releasePointerCapture, setPointerCapture } from '#platform'
  import { Presence } from '../../bits/behaviors/presence.svelte.js'
  import { bindRefAttach } from '../../bits/bind-ref.js'
  import * as Sheet from '../sheet/index.js'
  import Grip from '../resizable/Grip.svelte'
  import { cn } from '../cn.js'
  import { useSidebar } from './context.svelte.js'

  let {
    ref = $bindable(null),
    side = 'left',
    variant = 'sidebar',
    collapsible = 'offcanvas',
    resizable = false,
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
  let floats = $derived(variant === 'floating' || variant === 'inset')
  // Room for the padding around a floating sidebar.
  let width = $derived(collapsed && collapsible === 'icon' ? config.iconWidth + (floats ? 16 : 0) : config.width)

  // Once it has slid out of view, Tab and screen readers must skip it.
  const presence = new Presence(true, 200)
  $effect(() => {
    if (presence.mounted !== !away || presence.endingStyle) presence.setPresent(!away)
  })
  $effect(() => () => presence.destroy())

  let resizeEl = null
  let resizing = $state(false)
  let resizeStartX = 0
  let resizeStartW = 0

  function onResizeDown(ev) {
    resizing = true
    resizeStartX = pointOf(ev).x
    resizeStartW = width
    setPointerCapture(resizeEl, ev.pointerId)
  }

  function onResizeMove(ev) {
    if (!resizing) return
    const dx = pointOf(ev).x - resizeStartX
    const next = side === 'left' ? resizeStartW + dx : resizeStartW - dx
    sidebar.setWidth(next)
  }

  function onResizeUp(ev) {
    if (!resizing) return
    resizing = false
    releasePointerCapture(resizeEl, ev.pointerId)
  }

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
          'flex h-full min-h-0 w-full flex-col border-sidebar-border pt-safe pb-safe',
          at.safe,
          variant === 'glass'
            ? 'rounded-[10px] border bg-sidebar/80 backdrop-blur-2xl backdrop-saturate-150 overflow-hidden'
            : 'bg-sidebar',
          variant === 'sidebar' && at.border,
          variant === 'floating' && 'rounded-lg border shadow-sm',
          className,
        )}>
        {@render children?.()}
      </box>
      {#if resizable && !away && !collapsed}
        <box
          {@attach (n) => { resizeEl = n; return () => { if (resizeEl === n) resizeEl = null } }}
          data-dragging={resizing ? '' : undefined}
          class={cn(
            'group/resize absolute inset-y-0 z-20 flex w-2 items-center justify-center cursor-col-resize',
            side === 'left' ? '-right-1' : '-left-1',
          )}
          onpointerdown={onResizeDown}
          onpointermove={onResizeMove}
          onpointerup={onResizeUp}
          onpointercancel={onResizeUp}>
          <Grip direction="horizontal" active={resizing} accentClass="via-primary" class="group-hover/resize:opacity-100" />
        </box>
      {/if}
    </box>
  </box>
{/if}
