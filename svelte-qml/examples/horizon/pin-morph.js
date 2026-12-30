// Pure pin-window morph sampling for dock ↔ modal ↔ compact window transitions.
import { sampleNamedCurve } from './formula-sheet.js'

export function pinTargetRect(mode, wsRect, mobile = false, dockWidth = 380) {
  const W = Math.max(320, wsRect?.w ?? 1024)
  const H = Math.max(200, wsRect?.h ?? 620)
  if (mode === 'dock') {
    const w = Math.max(260, Math.min(Math.floor(W * 0.55), dockWidth))
    return { x: W - w - 6, y: 6, w, h: Math.max(140, H - 12) }
  }
  if (mode === 'window') {
    const w = Math.min(320, Math.max(220, W - 24))
    const h = Math.min(220, Math.max(140, H - 24))
    return { x: Math.max(6, W - w - 6), y: Math.max(6, H - h - 6), w, h }
  }
  if (mobile) return { x: 6, y: 6, w: Math.max(0, W - 12), h: Math.max(0, H - 12) }
  const w = Math.round(W * 0.75)
  const h = Math.round(H * 0.75)
  return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h }
}

export function easeOutExpo(t) {
  return sampleNamedCurve('easeOutExpo', t)
}

/** Match horizon layout Out Expo cubic-bezier(0.16, 1, 0.3, 1) closely. */
export function easePinMorph(t) {
  return sampleNamedCurve('pinMorph', t)
}

export function samplePinMorph(fromRect, toRect, fromScrim = 0, toScrim = 0, t = 0) {
  const p = easePinMorph(t)
  return {
    x: fromRect.x + (toRect.x - fromRect.x) * p,
    y: fromRect.y + (toRect.y - fromRect.y) * p,
    w: fromRect.w + (toRect.w - fromRect.w) * p,
    h: fromRect.h + (toRect.h - fromRect.h) * p,
    scrim: fromScrim + (toScrim - fromScrim) * p,
    tintMix: p,
    progress: p
  }
}
