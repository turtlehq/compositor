<script>
  import { releasePointerCapture, setPointerCapture } from '#platform'
  import { Content, Portal } from '../../bits/dialog/index.js'
  import { dialogContext } from '../../bits/dialog/dialog.svelte.js'
  import Overlay from '../dialog/Overlay.svelte'
  import { cn } from '../cn.js'
  import { drawerContext } from './context.js'

  let {
    ref = $bindable(null),
    portalProps = {},
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  const drawer = drawerContext.get()
  const dialog = dialogContext.get()

  let dir = $derived(drawer.direction)
  let dragging = $state(false)
  let startCoord = 0
  let dragOffset = $state(0)
  let handleEl = null

  const SIDES = {
    bottom: 'inset-x-0 bottom-0 max-h-[85%] rounded-t-2xl border-t pb-safe motion-safe:data-[starting-style]:translate-y-full motion-safe:data-[ending-style]:translate-y-full',
    top: 'inset-x-0 top-0 max-h-[85%] rounded-b-2xl border-b pt-safe motion-safe:data-[starting-style]:-translate-y-full motion-safe:data-[ending-style]:-translate-y-full',
    left: 'inset-y-0 left-0 w-72 border-r pl-safe pt-safe pb-safe motion-safe:data-[starting-style]:-translate-x-full motion-safe:data-[ending-style]:-translate-x-full',
    right: 'inset-y-0 right-0 w-72 border-l pr-safe pt-safe pb-safe motion-safe:data-[starting-style]:translate-x-full motion-safe:data-[ending-style]:translate-x-full',
  }

  let dragTransform = $derived.by(() => {
    if (dragOffset <= 0) return ''
    if (dir === 'bottom') return `translate-y-[${dragOffset}px]`
    if (dir === 'top') return `-translate-y-[${dragOffset}px]`
    if (dir === 'left') return `-translate-x-[${dragOffset}px]`
    return `translate-x-[${dragOffset}px]`
  })

  function coord(ev) {
    return dir === 'left' || dir === 'right' ? ev.clientX : ev.clientY
  }

  function deltaInDismissDir(ev) {
    const d = coord(ev) - startCoord
    if (dir === 'top' || dir === 'left') return Math.max(0, Math.round(-d))
    return Math.max(0, Math.round(d))
  }

  function onHandleDown(ev) {
    dragging = true
    startCoord = coord(ev)
    dragOffset = 0
    if (handleEl) setPointerCapture(handleEl, ev.pointerId)
  }

  function onHandleMove(ev) {
    if (!dragging) return
    dragOffset = deltaInDismissDir(ev)
  }

  function onHandleUp(ev) {
    if (!dragging) return
    dragging = false
    if (handleEl) releasePointerCapture(handleEl, ev.pointerId)
    if (dragOffset >= 72) {
      dragOffset = 0
      dialog.close()
    } else {
      dragOffset = 0
    }
  }

  function bindHandle(node) {
    handleEl = node
    return () => {
      if (handleEl === node) handleEl = null
    }
  }

  const MOTION =
    'motion-safe:transition-transform motion-safe:ease-out motion-safe:duration-300 motion-safe:data-[ending-style]:duration-150'
</script>

<Portal {...portalProps}>
  <Overlay>
    <Content
      bind:ref
      data-drawer-direction={dir}
      class={cn(
        'absolute flex flex-col bg-background border-border shadow-lg cursor-default',
        SIDES[dir] ?? SIDES.bottom,
        !dragging && MOTION,
        dragTransform,
        className,
      )}
      {...rest}>
      {#if dir === 'bottom'}
        <box
          {@attach bindHandle}
          objectName="drawer-handle"
          class="w-16 h-1.5 rounded-full bg-muted self-center mt-3 mb-1 cursor-grab"
          onpointerdown={onHandleDown}
          onpointermove={onHandleMove}
          onpointerup={onHandleUp} />
      {/if}
      {@render children?.()}
      {#if dir === 'top'}
        <box
          {@attach bindHandle}
          objectName="drawer-handle"
          class="w-16 h-1.5 rounded-full bg-muted self-center mb-3 mt-1 cursor-grab"
          onpointerdown={onHandleDown}
          onpointermove={onHandleMove}
          onpointerup={onHandleUp} />
      {/if}
    </Content>
  </Overlay>
</Portal>

