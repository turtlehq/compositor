// TurtleOS/Hyprland-derived group-tab motion tokens and reveal-underneath helpers.
import { cubicBezier } from './scroll-motion.js'

export const SOFT_EASE_OUT_POINTS = [0.25, 1, 0.5, 1]
export const GROUP_SWITCH_MS = 450
export const TAB_GEOMETRY_MS = 300
export const HOVER_MS = 140

export const MOTION_CURVES = {
  softEaseOut: [0.25, 1, 0.5, 1],
  easeOutQuint: [0.23, 1, 0.32, 1],
  easeInOutCubic: [0.65, 0.05, 0.36, 1],
  quick: [0.15, 0, 0.1, 1]
}

export function softEaseOut(t) {
  return cubicBezier(...SOFT_EASE_OUT_POINTS)(Math.max(0, Math.min(1, t)))
}

export function curveByName(name = 'softEaseOut') {
  const points = MOTION_CURVES[name] ?? SOFT_EASE_OUT_POINTS
  return cubicBezier(points[0], points[1], points[2], points[3])
}

export function groupSlidePlan({ fromIndex = 0, toIndex = 0, bodyWidth = 0 } = {}) {
  const dir = toIndex > fromIndex ? 1 : -1
  return {
    dir,
    bodyWidth: Math.max(0, bodyWidth),
    outgoingFromX: 0,
    outgoingToX: -dir * Math.max(0, bodyWidth),
    incomingX: 0
  }
}

export function sampleGroupSlide(plan, elapsedMs = 0, durationMs = GROUP_SWITCH_MS, curve = softEaseOut) {
  const raw = durationMs <= 0 ? 1 : Math.min(1, Math.max(0, elapsedMs / durationMs))
  const progress = (typeof curve === 'function' ? curve : softEaseOut)(raw)
  const outgoingX = plan.outgoingFromX + (plan.outgoingToX - plan.outgoingFromX) * progress
  return {
    outgoingX,
    incomingX: plan.incomingX,
    progress,
    done: raw >= 1
  }
}

export function retargetGroupSlide({
  plan = null,
  elapsedMs = 0,
  durationMs = GROUP_SWITCH_MS,
  curve = softEaseOut,
  fromIndex = 0,
  toIndex = 0,
  bodyWidth = 0
} = {}) {
  const current = plan ? sampleGroupSlide(plan, elapsedMs, durationMs, curve) : { outgoingX: 0, done: true }
  return {
    cancelled: Boolean(plan) && !current.done,
    outgoingX: current.outgoingX,
    next: groupSlidePlan({ fromIndex, toIndex, bodyWidth })
  }
}

export function shouldSnapLayout({ prevWidth = 0, nextWidth = 0 } = {}) {
  return Math.abs(nextWidth - prevWidth) > 0.5
}
