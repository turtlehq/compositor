// TurtleOS/Hyprland-derived group-tab motion tokens and reveal-underneath helpers.
import { cubicBezier } from './scroll-motion.js'

// Brand curve tokens (motion-catalog): Snappy is --ease-tab, Out Expo is --ease-layout.
export const SNAPPY_POINTS = [0.2, 0, 0, 1]
export const OUT_EXPO_POINTS = [0.16, 1, 0.3, 1]
export const SOFT_EASE_OUT_POINTS = [0.25, 1, 0.5, 1]
// One shared duration keeps tab geometry, group slides, window slides and
// workspace slides in lockstep. GROUP_SWITCH_MS stays exported for callers.
export const TRANSITION_MS = 170
export const GROUP_SWITCH_MS = TRANSITION_MS
export const TAB_GEOMETRY_MS = TRANSITION_MS
export const HOVER_MS = 140

export const MOTION_CURVES = {
  snappy: SNAPPY_POINTS,
  outExpo: OUT_EXPO_POINTS,
  softEaseOut: SOFT_EASE_OUT_POINTS,
  easeOutQuint: [0.23, 1, 0.32, 1],
  easeInOutCubic: [0.65, 0.05, 0.36, 1],
  quick: [0.15, 0, 0.1, 1]
}

// Named curve aliases shared with formula-motion / core curve names.
const CURVE_ALIASES = {
  tab: 'snappy',
  easeTab: 'snappy',
  snappy: 'snappy',
  layout: 'outExpo',
  easeLayout: 'outExpo',
  outExpo: 'outExpo',
  expo: 'outExpo'
}

export function canonicalCurveName(name = 'snappy') {
  if (CURVE_ALIASES[name]) return CURVE_ALIASES[name]
  if (name === 'easeOutCirc') return 'easeOutCirc'
  if (MOTION_CURVES[name]) return name
  return 'snappy'
}

export function easeOutCirc(t) {
  if (t <= 0) return 0
  if (t >= 1) return 1
  return Math.sqrt(1 - (t - 1) * (t - 1))
}

export function snappy(t) {
  return cubicBezier(...SNAPPY_POINTS)(Math.max(0, Math.min(1, t)))
}

export function outExpo(t) {
  return cubicBezier(...OUT_EXPO_POINTS)(Math.max(0, Math.min(1, t)))
}

export function softEaseOut(t) {
  return cubicBezier(...SOFT_EASE_OUT_POINTS)(Math.max(0, Math.min(1, t)))
}

export function curveByName(name = 'snappy') {
  const canonical = canonicalCurveName(name)
  if (canonical === 'easeOutCirc') return easeOutCirc
  const points = MOTION_CURVES[canonical] ?? SNAPPY_POINTS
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

export function sampleGroupSlide(plan, elapsedMs = 0, durationMs = GROUP_SWITCH_MS, curve = snappy) {
  const raw = durationMs <= 0 ? 1 : Math.min(1, Math.max(0, elapsedMs / durationMs))
  const progress = (typeof curve === 'function' ? curve : curveByName(curve))(raw)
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
  curve = snappy,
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
