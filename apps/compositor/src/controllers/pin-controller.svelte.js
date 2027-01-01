import { getVirtualClock, pointOf, releasePointerCapture, setPointerCapture } from '#platform'
import { pinTargetRect as pinMorphTargetRect } from '../motion/pin-morph.js'
import { softEaseOut } from '../motion/group-motion.js'
import {
  createEased,
  easedMoving,
  easedValue,
  aimEased,
  createEasedRect,
  easedRectMoving,
  aimEasedRect,
  sampleEasedRect
} from '../motion/eased.js'

const PIN_OPEN_MS = 450
const PIN_CURVE = softEaseOut
const PIN_CLOSE_RATIO = 1.6 / 2.2 // matches looknfeel.lua specialWorkspaceOut (~0.73x)

function slideVertOffset(h) {
  return Math.max(12, Math.min(32, Math.round((h || 400) * 0.04)))
}

/**
 * Unified interruptible SEased pin-overlay controller for open/close
 * (slidefadevert 4% + fadeDim), pane <-> pin morphs, modal <-> dock morphs,
 * and instant dock-edge resizing. Layout mutations stay in App.svelte.
 */
export function createPinController(host) {
  let pinOpen = $state(false)
  let pinMode = $state('modal')
  let pinDockWidth = $state(380)
  let pinRect = $state({ x: 0, y: 0, w: 0, h: 0 })
  let pinResize = $state(null)
  let pinAnimRaf = 0
  let pinBootstrapped = false
  let pinEnterShown = $state(false)
  let pinScrim = $state(0)
  let pinTintMix = $state(0)
  let pinOpacity = $state(0)
  let pinOffsetY = $state(0)
  let pinExiting = $state(false)
  let pendingUnpin = null
  let pinTransferActive = $state(false)

  const rectEased = createEasedRect({ x: 0, y: 0, w: 0, h: 0 })
  const scrimEased = createEased(0)
  const tintEased = createEased(0)
  const opacityEased = createEased(0)
  const offsetYEased = createEased(0)
  let onSettleCallback = null

  function clockNow() {
    return getVirtualClock()?.now() ?? Date.now()
  }

  function pinTargetRect(mode) {
    return pinMorphTargetRect(mode, host.getWsRect(), host.isMobileShell(), pinDockWidth)
  }

  function isInstant(extra = false) {
    return host.getMotionTier() !== 'full' || host.isSystemReduced() || Boolean(extra)
  }

  function cancelPinAnim() {
    if (pinAnimRaf) {
      cancelAnimationFrame(pinAnimRaf)
      pinAnimRaf = 0
    }
    onSettleCallback = null
  }

  function sampleAll(now) {
    pinRect = sampleEasedRect(rectEased, now, PIN_CURVE)
    pinScrim = easedValue(scrimEased, now, PIN_CURVE)
    pinTintMix = easedValue(tintEased, now, PIN_CURVE)
    pinOpacity = easedValue(opacityEased, now, PIN_CURVE)
    pinOffsetY = easedValue(offsetYEased, now, PIN_CURVE)
  }

  function anyChannelMoving(now) {
    return (
      easedRectMoving(rectEased, now) ||
      easedMoving(scrimEased, now) ||
      easedMoving(tintEased, now) ||
      easedMoving(opacityEased, now) ||
      easedMoving(offsetYEased, now)
    )
  }

  function pumpLoop() {
    pinAnimRaf = 0
    const now = clockNow()
    sampleAll(now)
    if (anyChannelMoving(now)) {
      pinAnimRaf = requestAnimationFrame(pumpLoop)
      return
    }
    const cb = onSettleCallback
    onSettleCallback = null
    cb?.()
  }

  function startPump(onDone = null) {
    onSettleCallback = onDone
    const now = clockNow()
    sampleAll(now)
    if (anyChannelMoving(now)) {
      if (!pinAnimRaf) pinAnimRaf = requestAnimationFrame(pumpLoop)
    } else {
      const cb = onSettleCallback
      onSettleCallback = null
      cb?.()
    }
  }

  function stageRectToChassis(r) {
    if (!r || !(r.w > 0) || !(r.h > 0)) return null
    const wsRect = host.getWsRect()
    return { x: r.x - wsRect.x, y: r.y - wsRect.y, w: r.w, h: r.h }
  }

  function pinSourceRect(paneId, viewId) {
    const stageApi = host.getStageApi()
    const r = stageApi?.getPaneRect?.(paneId) ?? stageApi?.getViewRect?.(viewId)
    return stageRectToChassis(r)
  }

  function snapRectState(target, scrim = 0, tint = 0, opacity = 1, offsetY = 0) {
    const now = clockNow()
    aimEasedRect(rectEased, target, now, 0, PIN_CURVE, true)
    aimEased(scrimEased, scrim, now, 0, PIN_CURVE, true, 0.001)
    aimEased(tintEased, tint, now, 0, PIN_CURVE, true, 0.001)
    aimEased(opacityEased, opacity, now, 0, PIN_CURVE, true, 0.001)
    aimEased(offsetYEased, offsetY, now, 0, PIN_CURVE, true, 0.1)
    sampleAll(now)
  }

  function animatePinRect(target, opts = {}) {
    cancelPinAnim()
    const targetMode = opts.mode ?? pinMode
    const toScrim = opts.toScrim ?? (targetMode === 'modal' ? 0.5 : 0)
    const toTint = opts.toTint ?? (targetMode === 'modal' ? 1 : 0)
    const toOpacity = opts.toOpacity ?? 1
    const toOffsetY = opts.toOffsetY ?? 0
    const onDone = opts.onDone
    const instant = isInstant(opts.instant)
    const targetGeo = { x: target.x, y: target.y, w: target.w, h: target.h }
    const now = clockNow()
    const dur = instant ? 0 : (opts.duration ?? PIN_OPEN_MS)

    aimEasedRect(rectEased, targetGeo, now, dur, PIN_CURVE, instant)
    aimEased(scrimEased, toScrim, now, dur, PIN_CURVE, instant, 0.001)
    aimEased(tintEased, toTint, now, dur, PIN_CURVE, instant, 0.001)
    aimEased(opacityEased, toOpacity, now, dur, PIN_CURVE, instant, 0.001)
    aimEased(offsetYEased, toOffsetY, now, dur, PIN_CURVE, instant, 0.1)
    startPump(onDone)
  }

  function animatePinTo(target, nextMode = pinMode) {
    animatePinRect(target, {
      mode: nextMode,
      toScrim: nextMode === 'modal' ? 0.5 : 0,
      toTint: nextMode === 'modal' ? 1 : 0,
      toOpacity: 1,
      toOffsetY: 0
    })
  }

  function beginPinEnter() {
    pinExiting = false
    pinEnterShown = true
  }

  function cancelPinEnter() {
    pinEnterShown = false
  }

  function clearPinExitTimer() {
    // Unified into SEased RAF settle; kept for API compatibility.
  }

  function snapClosed() {
    cancelPinAnim()
    pinExiting = false
    pinEnterShown = false
    pinOpen = false
    snapRectState(pinRect, 0, 0, 0, 0)
  }

  function closePin() {
    if (pendingUnpin) {
      host.finishPendingUnpin()
      return
    }
    if (!pinOpen && !pinExiting) return
    if (isInstant()) {
      snapClosed()
      return
    }
    pinExiting = true
    pinEnterShown = false
    const now = clockNow()
    const outDur = Math.round(PIN_OPEN_MS * PIN_CLOSE_RATIO)
    const dropY = slideVertOffset(pinRect.h)

    // Reverse smoothly from current visual state on the same ease-out curve.
    aimEased(scrimEased, 0, now, outDur, PIN_CURVE, false, 0.001)
    aimEased(tintEased, 0, now, outDur, PIN_CURVE, false, 0.001)
    aimEased(opacityEased, 0, now, outDur, PIN_CURVE, false, 0.001)
    aimEased(offsetYEased, dropY, now, outDur, PIN_CURVE, false, 0.1)
    startPump(() => {
      pinExiting = false
      pinOpen = false
    })
  }

  function presentPinOpen(sourceRect) {
    const target = pinTargetRect(pinMode)
    const toScrim = pinMode === 'modal' ? 0.5 : 0
    const toTint = pinMode === 'modal' ? 1 : 0
    const instant = isInstant()
    const canMorph = Boolean(sourceRect && sourceRect.w > 0 && sourceRect.h > 0 && !instant)
    const reversingClose = pinOpen && pinExiting && !canMorph

    cancelPinAnim()
    pinExiting = false
    pinOpen = true
    pinEnterShown = true

    if (canMorph) {
      snapRectState(sourceRect, 0, 0, 1, 0)
      animatePinRect(target, { toScrim, toTint, toOpacity: 1, toOffsetY: 0 })
      return
    }

    if (reversingClose) {
      // Mid-close reopen: retarget seamlessly from current opacity/offsetY/scrim.
      animatePinRect(target, { toScrim, toTint, toOpacity: 1, toOffsetY: 0 })
      return
    }

    if (instant) {
      snapRectState(target, toScrim, toTint, 1, 0)
      return
    }

    // Fresh toggle open: slidefadevert 4% + fadeDim (mirrors specialWorkspaceIn).
    snapRectState(target, 0, 0, 0, slideVertOffset(target.h))
    animatePinRect(target, { toScrim, toTint, toOpacity: 1, toOffsetY: 0 })
  }

  function togglePinOpen() {
    if (pendingUnpin) {
      host.finishPendingUnpin()
      return
    }
    host.hapticTick('toggle')
    const stageApi = host.getStageApi()
    if (!pinOpen || pinExiting) {
      host.ensurePinConfig()
      if (pinMode === 'dock') stageApi?.captureBefore('pointer')
      presentPinOpen(null)
    } else {
      if (pinMode === 'dock') stageApi?.captureBefore('pointer')
      closePin()
    }
  }

  function togglePinMode() {
    if (pendingUnpin) {
      host.finishPendingUnpin()
      return
    }
    const stageApi = host.getStageApi()
    if (!pinOpen || pinExiting) {
      pinMode = 'dock'
      host.ensurePinConfig()
      stageApi?.captureBefore('pointer')
      presentPinOpen(null)
      return
    }
    const nextMode = pinMode === 'modal' ? 'dock' : 'modal'
    stageApi?.captureBefore('pointer')
    pinMode = nextMode
    animatePinTo(pinTargetRect(nextMode), nextMode)
  }

  function onPinResizeDown(ev) {
    if (pinMode !== 'dock') return
    pinResize = { node: ev.currentTarget, pointerId: ev.pointerId }
    setPointerCapture(ev.currentTarget, ev.pointerId)
  }

  function onPinResizeMove(ev) {
    if (!pinResize) return
    const pt = pointOf(ev)
    const wsRect = host.getWsRect()
    const cardRight = wsRect.x + wsRect.w
    const maxW = Math.max(260, Math.floor(Math.max(320, wsRect.w) * 0.55))
    const w = Math.max(260, Math.min(maxW, Math.round(cardRight - pt.x - 6)))
    if (w !== pinDockWidth) {
      cancelPinAnim()
      pinDockWidth = w
      const next = pinTargetRect('dock')
      snapRectState(next, pinScrim, pinTintMix, pinOpacity, 0)
    }
  }

  function onPinResizeUp() {
    if (!pinResize) return
    const { node, pointerId } = pinResize
    pinResize = null
    releasePointerCapture(node, pointerId)
  }

  function bootstrapFromWorkspace(startPinMode) {
    if (startPinMode && !pinBootstrapped) {
      pinBootstrapped = true
      pinMode = startPinMode
      togglePinOpen()
      return true
    }
    return false
  }

  function syncRectIfOpen() {
    if (pinOpen && !pinResize && !pinAnimRaf) {
      const next = pinTargetRect(pinMode)
      snapRectState(next, pinScrim, pinTintMix, pinOpacity, pinOffsetY)
    }
  }

  function dockInset(wsWidth) {
    if (!(pinOpen && !pinExiting && pinMode === 'dock')) return 0
    return Math.max(260, Math.min(Math.floor(Math.max(320, wsWidth) * 0.55), pinDockWidth)) + 6
  }

  function beginTransfer(job) {
    cancelPinAnim()
    pinExiting = false
    pinEnterShown = true
    pendingUnpin = job
    pinTransferActive = true
  }

  function takePendingUnpin() {
    const job = pendingUnpin
    pendingUnpin = null
    pinTransferActive = false
    return job
  }

  return {
    get pinOpen() { return pinOpen },
    set pinOpen(v) { pinOpen = v },
    get pinMode() { return pinMode },
    set pinMode(v) { pinMode = v },
    get pinDockWidth() { return pinDockWidth },
    get pinRect() { return pinRect },
    set pinRect(v) {
      pinRect = v
      const now = clockNow()
      aimEasedRect(rectEased, v, now, 0, PIN_CURVE, true)
    },
    get pinResize() { return pinResize },
    get pinAnimRaf() { return pinAnimRaf },
    get pinEnterShown() { return pinEnterShown },
    set pinEnterShown(v) { pinEnterShown = v },
    get pinScrim() { return pinScrim },
    set pinScrim(v) { pinScrim = v },
    get pinTintMix() { return pinTintMix },
    set pinTintMix(v) { pinTintMix = v },
    get pinOpacity() { return pinOpacity },
    get pinOffsetY() { return pinOffsetY },
    get pinExiting() { return pinExiting },
    set pinExiting(v) { pinExiting = v },
    get pendingUnpin() { return pendingUnpin },
    get pinTransferActive() { return pinTransferActive },
    pinTargetRect,
    cancelPinAnim,
    stageRectToChassis,
    pinSourceRect,
    animatePinRect,
    animatePinTo,
    beginPinEnter,
    cancelPinEnter,
    clearPinExitTimer,
    snapClosed,
    closePin,
    presentPinOpen,
    togglePinOpen,
    togglePinMode,
    onPinResizeDown,
    onPinResizeMove,
    onPinResizeUp,
    bootstrapFromWorkspace,
    syncRectIfOpen,
    dockInset,
    beginTransfer,
    takePendingUnpin
  }
}
