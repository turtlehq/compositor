<script>
  // Frosted plate for passing overlays (menus, pin chassis, settings).
  // QML has no CSS backdrop-filter over arbitrary siblings, so the app's glass
  // recipe is used everywhere: a blurred copy of the L0 wallpaper aligned to
  // root coordinates, then an alpha tint and a hairline border.
  import { HL_GLASS, WALLPAPER_SRC } from './palette.js'

  let {
    x = 0,
    y = 0,
    width = 0,
    height = 0,
    rootWidth = 1440,
    rootHeight = 900,
    radius = 'rounded-[8px]',
    tint = 'bg-[var(--hl-popover)]/72',
    border = HL_GLASS.borderHover,
    src = WALLPAPER_SRC,
    name = 'glass-plate-blur'
  } = $props()
</script>

<box class="absolute overflow-hidden pointer-events-none" x={0} y={0} {width} {height}>
  <image
    objectName={name}
    src={src}
    x={-x}
    y={-y}
    width={rootWidth}
    height={rootHeight}
    class="absolute object-cover pointer-events-none blur-2xl saturate-150 contrast-106" />
</box>
<box class={`absolute pointer-events-none ${tint}`} x={0} y={0} {width} {height} />
<box class={`absolute pointer-events-none ${radius} border border-[${border}]`} x={0} y={0} {width} {height} />
