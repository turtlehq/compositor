<script>
  // Frosted plate for passing overlays (menus, pin chassis, settings).
  // QML has no CSS backdrop-filter over arbitrary siblings, so the app's glass
  // recipe is used everywhere: a blurred copy of the L0 wallpaper aligned to
  // root coordinates, then an alpha tint and a hairline border.
  import { HL_GLASS, WALLPAPER_SRC } from '../theme/palette.js'
  import { blurForCssSigma } from '@turtle/svelte-qml/fx-tokens.js'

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

  const RADIUS_PX = {
    'rounded-none': 0,
    'rounded-sm': 2,
    rounded: 4,
    'rounded-md': 6,
    'rounded-lg': 8,
    'rounded-xl': 12,
    'rounded-2xl': 16,
    'rounded-3xl': 24,
    'rounded-full': 9999
  }

  function radiusPxFrom(value) {
    const match = /^rounded-\[(\d+(?:\.\d+)?)px\]$/.exec(value)
    if (match) return Number(match[1])
    return RADIUS_PX[value] ?? 0
  }

  // Raw (unproxied) item handle: QML can't convert a Svelte state proxy back to QObject*.
  let blurNode = $state.raw(null)
  let blurComp = null
  let blurKey = ''

  function clearBlurEffect(item) {
    if (!item?.layer || !blurComp) return
    item.layer.effect = null
    item.layer.enabled = false
    try {
      blurComp.destroy?.()
    } catch {}
    blurComp = null
    blurKey = ''
  }

  // Qt Quick's `clip` is rectangular and ignores item radius, so the blurred
  // wallpaper would bleed square corners past the plate. The wallpaper layer
  // carries both the blur and a rounded mask in one MultiEffect; doing the mask
  // on a parent layer does not clip a separately layered child.
  $effect(() => {
    const node = blurNode
    const px = Math.round(x)
    const py = Math.round(y)
    const w = Math.round(width)
    const h = Math.round(height)
    const rw = Math.round(rootWidth)
    const rh = Math.round(rootHeight)
    const r = radiusPxFrom(radius)
    const item = node?.item
    if (!item?.layer) return
    if (px < 0 || py < 0 || w <= 0 || h <= 0 || rw <= 0 || rh <= 0 || r <= 0) {
      clearBlurEffect(item)
      return
    }
    const blur = blurForCssSigma(40)
    const blurProps = blur
      ? `blurEnabled: true; blur: ${blur.blur}; blurMax: ${blur.blurMax}; ${blur.blurMultiplier != null ? `blurMultiplier: ${blur.blurMultiplier};` : ''}`
      : ''
    const key = `${px},${py},${w},${h},${rw},${rh},${r}:${blurProps}`
    if (key === blurKey) return
    const qml = `import QtQuick
import QtQuick.Effects
Component {
  MultiEffect {
    autoPaddingEnabled: false
    ${blurProps}
    saturation: 0.5
    contrast: 0.06
    maskEnabled: true
    maskThresholdMin: 0.5
    maskSpreadAtMin: 1.0
    maskSource: ShaderEffectSource {
      hideSource: true
      live: true
      width: ${rw}
      height: ${rh}
      sourceItem: Item {
        width: ${rw}
        height: ${rh}
        Rectangle {
          x: ${px}
          y: ${py}
          width: ${w}
          height: ${h}
          radius: ${r}
          color: "white"
        }
      }
    }
  }
}`
    try {
      const comp = Qt.createQmlObject(qml, item.parent ?? item, 'horizon-glass-plate-blur')
      item.layer.effect = null
      if (blurComp) blurComp.destroy?.()
      blurComp = comp
      blurKey = key
      item.layer.enabled = true
      item.layer.effect = comp
    } catch (err) {
      console.warn('horizon glass plate blur unavailable:', err?.message ?? err)
      clearBlurEffect(item)
    }
  })

  function attachBlurMask(node) {
    blurNode = node
    return () => {
      if (blurNode === node) {
        blurNode = null
        clearBlurEffect(node?.item)
      }
    }
  }
</script>

<box class={`absolute overflow-hidden pointer-events-none ${radius}`} x={0} y={0} {width} {height}>
  <image
    {@attach attachBlurMask}
    objectName={name}
    src={src}
    x={-x}
    y={-y}
    width={rootWidth}
    height={rootHeight}
    class="absolute max-w-none object-cover pointer-events-none" />
</box>
<box class={`absolute pointer-events-none ${radius} ${tint} backdrop-blur-2xl`} x={0} y={0} {width} {height} />
<box class={`absolute pointer-events-none ${radius} border border-[${border}]`} x={0} y={0} {width} {height} />
