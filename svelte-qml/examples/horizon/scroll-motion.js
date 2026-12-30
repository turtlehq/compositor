// Ladybird-derived wheel scroll physics for Horizon tab strips.
import { sampleNamedCurve } from './formula-sheet.js'

export const WHEEL_NOTCH_PX = 112
export const WHEEL_MIN_MS = 100
export const WHEEL_MAX_MS = 200
export const WHEEL_EASE_POINTS = [0.42, 0, 0.58, 1]

export function cubicBezier(x1, y1, x2, y2) {
  const bx = (s) => ((1 - 3 * x2 + 3 * x1) * s + (3 * x2 - 6 * x1)) * s * s + 3 * x1 * s
  const by = (s) => ((1 - 3 * y2 + 3 * y1) * s + (3 * y2 - 6 * y1)) * s * s + 3 * y1 * s
  const dbx = (s) => 3 * (1 - 3 * x2 + 3 * x1) * s * s + 2 * (3 * x2 - 6 * x1) * s + 3 * x1
  return (t) => {
    if (t <= 0) return 0
    if (t >= 1) return 1
    let s = t
    for (let i = 0; i < 8; i++) {
      const err = bx(s) - t
      const d = dbx(s)
      if (Math.abs(err) < 1e-5) return by(s)
      if (Math.abs(d) < 1e-6) break
      s -= err / d
    }
    let lo = 0
    let hi = 1
    s = t
    for (let i = 0; i < 30; i++) {
      const x = bx(s)
      if (Math.abs(x - t) < 1e-5) break
      if (x < t) lo = s
      else hi = s
      s = (lo + hi) / 2
    }
    return by(s)
  }
}

function wheelEase(t) {
  return sampleNamedCurve('wheel', t)
}

export function wheelShouldHandle({ maxScroll = 0 } = {}) {
  return maxScroll > 0.5
}

export function classifyWheel(ev = {}) {
  let dx = ev.deltaX || 0
  let dy = ev.deltaY || 0
  if (ev.shiftKey && Math.abs(dx) < 0.01) {
    dx = dy
    dy = 0
  }
  if (Math.abs(dx) > Math.abs(dy)) {
    const magnitude = Math.abs(dx)
    const kind = isContinuous(ev, magnitude) ? 'continuous' : 'notch'
    const deltaPx = kind === 'continuous' ? dx : Math.sign(dx) * WHEEL_NOTCH_PX
    return { axis: 'x', kind, deltaPx }
  }
  if (Math.abs(dy) < 0.01) return { axis: 'none', kind: 'continuous', deltaPx: 0 }
  const magnitude = Math.abs(dy)
  const kind = isContinuous(ev, magnitude) ? 'continuous' : 'notch'
  const deltaPx = kind === 'continuous' ? dy : Math.sign(dy) * WHEEL_NOTCH_PX
  return { axis: 'y', kind, deltaPx }
}

function isContinuous(ev, magnitude) {
  // Line/page modes are always discrete. Pixel mode is continuous when the
  // delta is fractional or small (touchpad), including small integer deltas.
  if (ev.deltaMode !== undefined && ev.deltaMode !== 0) return false
  if (ev.deltaMode === undefined) return false
  return magnitude < 50 || !Number.isInteger(magnitude)
}

export function wheelDurationMs(distance) {
  const d = Math.abs(distance)
  return Math.max(WHEEL_MIN_MS, Math.min(WHEEL_MAX_MS, WHEEL_MAX_MS - ((d - 120) / 3600) * 1000))
}

export function sampleWheelScroll({ from = 0, to = 0, elapsedMs = 0, durationMs = WHEEL_MIN_MS } = {}) {
  const raw = durationMs <= 0 ? 1 : Math.min(1, Math.max(0, elapsedMs / durationMs))
  const progress = wheelEase(raw)
  return {
    x: from + (to - from) * progress,
    progress,
    done: raw >= 1
  }
}

export function retargetDestination({ current = 0, pending, deltaPx = 0, maxScroll = 0 } = {}) {
  const base = Number.isFinite(pending) ? pending : current
  return Math.max(0, Math.min(maxScroll, base + deltaPx))
}
