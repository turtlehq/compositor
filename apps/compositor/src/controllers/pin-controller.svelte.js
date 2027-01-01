import { getVirtualClock, pointOf, releasePointerCapture, setPointerCapture } from '#platform'
import { pinTargetRect as pinMorphTargetRect, samplePinMorph } from '../motion/pin-morph.js'

/**
 * Pin overlay animation, open/close, and dock-resize controller.
 * Layout mutations (pinConfig / workspace config) stay in App.svelte.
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
  let pinExiting = $state(false)
  let pinExitTimer = 0
  let pinEnterTimer = 0
  let pendingUnpin = null
  let pinTransferActive = $state(false)

  function pinTargetRect(mode) {
    return pinMorphTargetRect(mode, host.getWsRect(), host.isMobileShell(), pinDockWidth)
  }

  function cancelPinAnim() {
    if (pinAnimRaf) {
      cancelAnimationFrame(pinAnimRaf)
      pinAnimRaf = 0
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

  function animatePinRect(target, opts = {}) {
    cancelPinAnim()
    const targetMode = opts.mode ?? pinMode
    const toScrim = opts.toScrim ?? (targetMode === 'modal' ? 0.5 : 0)
    const toTint = opts.toTint ?? (targetMode === 'modal' ? 1 : 0)
    const fromScrim = pinScrim
    const fromMix = pinTintMix
    const onDone = opts.onDone
    const instant = host.getMotionTier() !== 'full' || host.isSystemReduced() || opts.instant
    const targetGeo = { x: target.x, y: target.y, w: target.w, h: target.h }
    if (instant) {
      pinRect = targetGeo
      pinScrim = toScrim
      pinTintMix = toTint
      onDone?.()
      return
    }
    const clockNow = () => getVirtualClock()?.now() ?? Date.now()
    const from = { ...pinRect }
    const startedAt = clockNow()
    const dur = opts.duration ?? 280
    const step = () => {
      const raw = Math.min(1, (clockNow() - startedAt) / dur)
      const sample = samplePinMorph(from, targetGeo, fromScrim, toScrim, raw)
      pinRect = { x: sample.x, y: sample.y, w: sample.w, h: sample.h }
      pinScrim = sample.scrim
      pinTintMix = fromMix + ((toTint - fromMix) * sample.progress)
      if (raw < 1) {
        pinAnimRaf = requestAnimationFrame(step)
      } else {
        pinAnimRaf = 0
        pinRect = targetGeo
        pinScrim = toScrim
        pinTintMix = toTint
        onDone?.()
      }
    }
    step()
  }

  function animatePinTo(target, nextMode = pinMode) {
    animatePinRect(target, {
      mode: nextMode,
      toScrim: nextMode === 'modal' ? 0.5 : 0,
      toTint: nextMode === 'modal' ? 1 : 0
    })
  }

  function beginPinEnter() {
    if (pinEnterTimer) {
      clearTimeout(pinEnterTimer)
      pinEnterTimer = 0
    }
    if (pinExitTimer) {
      clearTimeout(pinExitTimer)
      pinExitTimer = 0
    }
    pinExiting = false
    pinEnterShown = false
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        pinEnterShown = true
      })
    })
  }

  function cancelPinEnter() {
    if (pinEnterTimer) {
      clearTimeout(pinEnterTimer)
      pinEnterTimer = 0
    }
    pinEnterShown = false
  }

  function clearPinExitTimer() {
    if (pinExitTimer) {
      clearTimeout(pinExitTimer)
      pinExitTimer = 0
    }
  }

  function snapClosed() {
    pinExiting = false
    pinOpen = false
    pinScrim = 0
    pinTintMix = 0
  }

  function closePin() {
    if (pendingUnpin) {
      host.finishPendingUnpin()
      return
    }
    if (!pinOpen && !pinExiting) return
    cancelPinAnim()
    cancelPinEnter()
    if (host.getMotionTier() !== 'full' || host.isSystemReduced()) {
      pinExiting = false
      pinOpen = false
      return
    }
    pinExiting = true
    if (pinExitTimer) clearTimeout(pinExitTimer)
    pinExitTimer = setTimeout(() => {
      pinExitTimer = 0
      pinExiting = false
      pinOpen = false
    }, 160)
  }

  function presentPinOpen(sourceRect) {
    const target = pinTargetRect(pinMode)
    const toScrim = pinMode === 'modal' ? 0.5 : 0
    const toTint = pinMode === 'modal' ? 1 : 0
    const canMorph =
      sourceRect &&
      sourceRect.w > 0 &&
      sourceRect.h > 0 &&
      host.getMotionTier() === 'full' &&
      !host.isSystemReduced()
    cancelPinAnim()
    cancelPinEnter()
    clearPinExitTimer()
    pinExiting = false
    pinOpen = true
    if (canMorph) {
      pinEnterShown = true
      pinRect = { x: sourceRect.x, y: sourceRect.y, w: sourceRect.w, h: sourceRect.h }
      pinScrim = 0
      pinTintMix = 0
      animatePinRect(target, { toScrim, toTint })
      return
    }
    pinRect = target
    pinScrim = toScrim
    pinTintMix = toTint
    beginPinEnter()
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
      cancelPinAnim()
      cancelPinEnter()
      closePin()
    }
  }

  function togglePinMode() {
    if (pendingUnpin) {
      host.finishPendingUnpin()
      return
    }
    const stageApi = host.getStageApi()
    if (!pinOpen) {
      pinMode = 'dock'
      host.ensurePinConfig()
      stageApi?.captureBefore('pointer')
      pinOpen = true
      pinRect = pinTargetRect('dock')
      pinScrim = 0
      pinTintMix = 0
      beginPinEnter()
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
      pinRect = pinTargetRect('dock')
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
      pinRect = pinTargetRect(pinMode)
    }
  }

  function dockInset(wsWidth) {
    if (!(pinOpen && pinMode === 'dock')) return 0
    return Math.max(260, Math.min(Math.floor(Math.max(320, wsWidth) * 0.55), pinDockWidth)) + 6
  }

  function beginTransfer(job) {
    cancelPinEnter()
    clearPinExitTimer()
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
    set pinRect(v) { pinRect = v },
    get pinResize() { return pinResize },
    get pinAnimRaf() { return pinAnimRaf },
    get pinEnterShown() { return pinEnterShown },
    set pinEnterShown(v) { pinEnterShown = v },
    get pinScrim() { return pinScrim },
    set pinScrim(v) { pinScrim = v },
    get pinTintMix() { return pinTintMix },
    set pinTintMix(v) { pinTintMix = v },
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
