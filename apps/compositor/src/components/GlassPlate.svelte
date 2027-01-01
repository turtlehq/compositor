<script>
  // Frosted glass plate for passing overlays (menus, pin chassis, settings, confirm).
  // - Qt: captures the live sibling backdrop item via ShaderEffectSource (falling back
  //   to the L0 wallpaper image when no backdropNode is supplied) and applies a rounded
  //   MultiEffect Gaussian blur with a scene-parented maskRect so corners clip cleanly.
  // - Web: uses CSS backdrop-blur-2xl + backdrop-saturate-150 over the live DOM while
  //   keeping the root-aligned probe element at opacity-0.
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
    backdropNode = null,
    backdropX = null,
    backdropY = null,
    name = 'glass-plate-blur'
  } = $props()

  const isQt = typeof Qt !== 'undefined' && typeof Qt.createQmlObject === 'function'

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
  let hostNode = $state.raw(null)
  let blurNode = $state.raw(null)
  let captureObj = null
  let maskHelperObj = null
  let blurKey = ''

  function clearQtEffects(item) {
    if (item?.layer) {
      item.layer.effect = null
      item.layer.enabled = false
    }
    for (const obj of [maskHelperObj, captureObj]) {
      try {
        obj?.destroy?.()
      } catch {}
    }
    maskHelperObj = null
    captureObj = null
    blurKey = ''
  }

  $effect(() => {
    if (!isQt) return
    const host = hostNode?.item
    const target = blurNode?.item
    const bgItem = backdropNode?.item ?? null
    const px = Math.round(backdropX ?? x)
    const py = Math.round(backdropY ?? y)
    const w = Math.round(width)
    const h = Math.round(height)
    const r = radiusPxFrom(radius)

    if (!host || !target?.layer) return
    if (w <= 0 || h <= 0) {
      clearQtEffects(target)
      return
    }

    // 1. Live sibling capture: captures the exact (px, py, w, h) region of the sibling
    //    backdrop item (workspace-deck or horizon-root) into `target`.
    if (bgItem) {
      if (!captureObj) {
        try {
          captureObj = Qt.createQmlObject(
            `import QtQuick
ShaderEffectSource {
  anchors.fill: parent
  live: true
  recursive: false
  smooth: true
}`,
            target,
            'horizon-glass-live-capture'
          )
        } catch (err) {
          console.warn('horizon glass live capture unavailable:', err?.message ?? err)
        }
      }
      if (captureObj) {
        if (captureObj.sourceItem !== bgItem) captureObj.sourceItem = bgItem
        captureObj.sourceRect = Qt.rect(px, py, w, h)
      }
    } else if (captureObj) {
      try { captureObj.destroy?.() } catch {}
      captureObj = null
    }

    // 2. Scene-parented rounded mask + MultiEffect Component bound directly to `maskSrc`.
    const blur = blurForCssSigma(32)
    const blurProps = blur
      ? `blurEnabled: true; blur: ${blur.blur}; blurMax: ${blur.blurMax}; ${blur.blurMultiplier != null ? `blurMultiplier: ${blur.blurMultiplier};` : ''}`
      : 'blurEnabled: true; blur: 1.0; blurMax: 64;'
    const key = `${r > 0 ? 1 : 0}:${blurProps}`
    if (key !== blurKey) {
      const maskQml = r > 0
        ? `maskEnabled: true; maskSource: maskSrc; maskThresholdMin: 0.5; maskSpreadAtMin: 1.0;`
        : ''
      const qml = `import QtQuick
import QtQuick.Effects
Item {
  id: helper
  property real mw: ${w}
  property real mh: ${h}
  property real mr: ${r}
  width: mw
  height: mh
  visible: true
  Rectangle {
    id: maskRect
    width: helper.mw
    height: helper.mh
    radius: helper.mr
    color: "white"
    visible: false
  }
  ShaderEffectSource {
    id: maskSrc
    width: helper.mw
    height: helper.mh
    sourceItem: maskRect
    hideSource: true
    live: true
    visible: false
  }
  property Component effectComp: Component {
    MultiEffect {
      autoPaddingEnabled: false
      ${blurProps}
      saturation: 0.35
      contrast: 0.04
      ${maskQml}
    }
  }
}`
      try {
        const helper = Qt.createQmlObject(qml, host, 'horizon-glass-plate-blur')
        target.layer.effect = null
        if (maskHelperObj) maskHelperObj.destroy?.()
        maskHelperObj = helper
        blurKey = key
        target.layer.enabled = true
        target.layer.effect = helper.effectComp
      } catch (err) {
        console.warn('horizon glass plate blur unavailable:', err?.message ?? err)
        clearQtEffects(target)
      }
    } else if (maskHelperObj) {
      maskHelperObj.mw = w
      maskHelperObj.mh = h
      maskHelperObj.mr = r
    }
  })

  function attachHost(node) {
    hostNode = node
    return () => {
      if (hostNode === node) hostNode = null
    }
  }

  function attachBlurTarget(node) {
    blurNode = node
    return () => {
      if (blurNode === node) {
        blurNode = null
        clearQtEffects(node?.item)
      }
    }
  }
</script>

<box {@attach attachHost} class={`absolute overflow-hidden pointer-events-none ${radius}`} x={0} y={0} {width} {height}>
  {#if isQt}
    <box
      {@attach attachBlurTarget}
      objectName={name}
      x={0}
      y={0}
      {width}
      {height}
      class="absolute overflow-hidden pointer-events-none">
      {#if !backdropNode}
        <image
          src={src}
          x={-x}
          y={-y}
          width={rootWidth}
          height={rootHeight}
          class="absolute max-w-none object-cover pointer-events-none" />
      {/if}
    </box>
  {:else}
    <image
      objectName={name}
      src={src}
      x={-x}
      y={-y}
      width={rootWidth}
      height={rootHeight}
      class="absolute max-w-none object-cover pointer-events-none opacity-0" />
  {/if}
</box>
<box class={`absolute pointer-events-none ${radius} ${tint} backdrop-blur-2xl backdrop-saturate-150`} x={0} y={0} {width} {height} />
<box class={`absolute pointer-events-none ${radius} border border-[${border}]`} x={0} y={0} {width} {height} />
