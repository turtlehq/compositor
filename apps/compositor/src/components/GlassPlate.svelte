<script>
  // Frosted glass plate for floating overlays (menus, pin chassis, settings, confirm).
  // Delegates live backdrop capture + rounded-corner blur to @turtle/svelte-qml's
  // core `backdrop-blur-*` utility on both Qt and Web — zero custom QML here.
  import { HL_GLASS, WALLPAPER_SRC } from '../theme/palette.js'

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

  const isQt = typeof Qt !== 'undefined' && typeof Qt.createQmlObject === 'function'
</script>

{#if !isQt}
  <box class={`absolute overflow-hidden pointer-events-none ${radius}`} x={0} y={0} {width} {height}>
    <image
      objectName={name}
      src={src}
      x={-x}
      y={-y}
      width={rootWidth}
      height={rootHeight}
      class="absolute max-w-none object-cover pointer-events-none opacity-0" />
  </box>
{/if}
<box
  objectName={isQt ? name : undefined}
  class={`absolute pointer-events-none ${radius} ${tint} backdrop-blur-2xl backdrop-saturate-150`}
  x={0}
  y={0}
  {width}
  {height} />
<box class={`absolute pointer-events-none ${radius} border border-[${border}]`} x={0} y={0} {width} {height} />
