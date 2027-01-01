// Interruptible curve-eased scalar & rect primitives (ported from
// hypr-bottom-groupbar's SEased). Pure JS, QV4-safe for both Qt QML and Web.

export function createEased(initial = 0) {
  return {
    from: initial,
    to: initial,
    start: 0,
    dur: 0
  }
}

export function easedMoving(e, now) {
  return e.from !== e.to && e.dur > 0 && now - e.start < e.dur
}

export function easedValue(e, now, curve) {
  if (!easedMoving(e, now)) return e.to
  const raw = Math.max(0, Math.min(1, (now - e.start) / e.dur))
  const t = typeof curve === 'function' ? curve(raw) : raw
  return e.from + (e.to - e.from) * t
}

/**
 * Retarget an eased scalar mid-flight without jumping.
 * Captures the current visual value as the new `from` whenever `target` moves
 * past `eps`. Returns true while the scalar is still in motion.
 */
export function aimEased(e, target, now, durMs, curve, snap = false, eps = 0.5) {
  if (snap || !(durMs > 0)) {
    e.from = target
    e.to = target
    e.start = now
    e.dur = 0
    return false
  }
  if (Math.abs(target - e.to) > eps) {
    e.from = easedValue(e, now, curve)
    e.to = target
    e.start = now
    e.dur = durMs
  }
  return easedMoving(e, now)
}

export function createEasedRect(rect = { x: 0, y: 0, w: 0, h: 0 }) {
  return {
    x: createEased(rect.x ?? 0),
    y: createEased(rect.y ?? 0),
    w: createEased(rect.w ?? 0),
    h: createEased(rect.h ?? 0)
  }
}

export function easedRectMoving(r, now) {
  return (
    easedMoving(r.x, now) ||
    easedMoving(r.y, now) ||
    easedMoving(r.w, now) ||
    easedMoving(r.h, now)
  )
}

export function aimEasedRect(r, target, now, durMs, curve, snap = false, eps = 0.5) {
  const mx = aimEased(r.x, target.x, now, durMs, curve, snap, eps)
  const my = aimEased(r.y, target.y, now, durMs, curve, snap, eps)
  const mw = aimEased(r.w, target.w, now, durMs, curve, snap, eps)
  const mh = aimEased(r.h, target.h, now, durMs, curve, snap, eps)
  return mx || my || mw || mh
}

export function sampleEasedRect(r, now, curve) {
  return {
    x: easedValue(r.x, now, curve),
    y: easedValue(r.y, now, curve),
    w: easedValue(r.w, now, curve),
    h: easedValue(r.h, now, curve)
  }
}
