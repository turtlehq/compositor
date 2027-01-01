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

/**
 * Unified SEased drop-preview controller for internal and external drags.
 * Mirrors hypr-edge-drag: snaps rect on first appear + 140ms fade-in, glides
 * smoothly between tabbar / edge / center slots on the active tab curve, and
 * fades out in place when leaving all panes.
 */
export function createDropGhostController(opts) {
  let pos = $state(null) // Rect | null
  let opacity = $state(0)
  let meta = $state(null) // { kind, blocked, external } | null
  const rectEased = createEasedRect({ x: 0, y: 0, w: 0, h: 0 })
  const opacityEased = createEased(0)
  let raf = 0

  function cancel() {
    if (raf) {
      opts.cancelFrame(raf)
      raf = 0
    }
  }

  function step() {
    raf = 0
    const now = opts.nowMs()
    const curve = opts.getTabMotion().curve
    pos = sampleEasedRect(rectEased, now, curve)
    opacity = easedValue(opacityEased, now, curve)
    if (easedRectMoving(rectEased, now) || easedMoving(opacityEased, now)) {
      raf = opts.requestFrame(step)
      return
    }
    if (opacity <= 0.01) {
      pos = null
      opacity = 0
      meta = null
    }
  }

  function snap(target, nextMeta) {
    cancel()
    const now = opts.nowMs()
    const curve = opts.getTabMotion().curve
    aimEasedRect(rectEased, target, now, 0, curve, true)
    aimEased(opacityEased, 1, now, 0, curve, true, 0.001)
    pos = { ...target }
    opacity = 1
    meta = nextMeta
  }

  function update(target, nextMeta = null) {
    const now = opts.nowMs()
    const motion = opts.getTabMotion()
    const curve = motion.curve
    const instant = opts.getEffectiveMotion() !== 'full' || motion.snap

    if (!target) {
      if (!pos || instant) {
        cancel()
        aimEased(opacityEased, 0, now, 0, curve, true, 0.001)
        pos = null
        opacity = 0
        meta = null
        return
      }
      aimEased(opacityEased, 0, now, Math.max(1, motion.hoverMs || 140), curve, false, 0.001)
      if (!raf) raf = opts.requestFrame(step)
      return
    }

    const appearing = !pos || opacity <= 0.01
    meta = nextMeta ?? meta ?? { kind: 'center', blocked: false, external: false }
    if (instant) {
      snap(target, meta)
      return
    }

    const dur = Math.max(1, motion.durationMs)
    const fadeMs = Math.max(1, motion.hoverMs || 140)
    if (appearing) {
      aimEasedRect(rectEased, target, now, 0, curve, true)
      aimEased(opacityEased, 0, now, 0, curve, true, 0.001)
      aimEased(opacityEased, 1, now, fadeMs, curve, false, 0.001)
    } else {
      aimEasedRect(rectEased, target, now, dur, curve, false)
      aimEased(opacityEased, 1, now, fadeMs, curve, false, 0.001)
    }
    pos = sampleEasedRect(rectEased, now, curve)
    opacity = easedValue(opacityEased, now, curve)
    if (!raf) raf = opts.requestFrame(step)
  }

  return {
    get pos() { return pos },
    get opacity() { return opacity },
    get meta() { return meta },
    snap,
    update,
    cancel
  }
}
