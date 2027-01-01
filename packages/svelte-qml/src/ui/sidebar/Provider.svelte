<script>
  import { SidebarState, setSidebar } from './context.svelte.js'
  import Part from '../Part.svelte'

  let {
    ref = $bindable(null),
    open = $bindable(true),
    onOpenChange = undefined,
    // In pixels.
    width = $bindable(256),
    minWidth = 180,
    maxWidth = 560,
    onWidthChange = undefined,
    iconWidth = 48,
    mobileWidth = 288,
    mobileBelow = 768,
    // With Cmd or Ctrl. null turns it off.
    shortcut = 'b',
    ...rest
  } = $props()

  const sidebar = new SidebarState({
    get open() {
      return open
    },
    setOpen(next) {
      if (open === next) return
      open = next
      onOpenChange?.(next)
    },
    get width() {
      return width
    },
    setWidth(next) {
      const n = Number(next)
      if (!Number.isFinite(n)) return
      const clamped = Math.round(Math.max(minWidth, Math.min(maxWidth, n)))
      if (width === clamped) return
      width = clamped
      onWidthChange?.(clamped)
    },
    get minWidth() {
      return minWidth
    },
    get maxWidth() {
      return maxWidth
    },
    get iconWidth() {
      return iconWidth
    },
    get mobileWidth() {
      return mobileWidth
    },
    get mobileBelow() {
      return mobileBelow
    },
    get shortcut() {
      return shortcut
    },
  })
  setSidebar(sidebar)

  $effect(() => sidebar.listen())
</script>

<Part
  bind:ref
  base={['relative flex h-full w-full min-h-0 overflow-hidden', sidebar.variant === 'inset' ? 'bg-sidebar' : 'bg-background']}
  {...rest} />
