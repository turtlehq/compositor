// Shared tab-row motion resolver for Stage, nested GroupContent, and workspace tabs.
// Every tab-row animation (pill glide, sibling FLIP, entering tab, closing clone,
// and the pane/group/workspace content slide) reads its duration and curve from
// here so one interaction always moves in lockstep on Qt and web.
import {
  TAB_GEOMETRY_MS,
  HOVER_MS,
  canonicalCurveName,
  curveByName,
  snappy
} from './group-motion.js'
import { evaluateTreeField, treeOverrideActive } from './formula-sheet.js'

export { TAB_GEOMETRY_MS, HOVER_MS }

export const TAB_FLIP_THRESHOLD_PX = 1
export const TAB_SLIDE_CLEANUP_GRACE_MS = 40
export const TAB_CLOSE_CLEANUP_GRACE_MS = 80
export const TAB_PILL_FOLLOW_GRACE_MS = 48
export const TAB_CLOSE_SCALE_DELTA = 0.14
export const TAB_ENTER_SCALE = 0.88
export const TAB_ENTER_OFFSET_PX = 6
export const TAB_PILL_DRAG_OPACITY = 0.35
export const TAB_PILL_OPACITY_MS = 110
export const TAB_CLOSE_REVEAL_MS = 110
export const PILL_FOLLOW_MS = 110
export const RETIRE_DURATION_MS = 150
export const RETIRE_SCALE = 0.96
export const RETIRE_CLEANUP_GRACE_MS = 80
export const OVERFLOW_OPACITY_MS = 150
export const OVERFLOW_TRANSFORM_MS = 160
export const SHAKE_TRANSLATE_MS = 280
export const SHAKE_RING_MS = 360
export const SHAKE_AMPLITUDE_PX = 6
export const REDUCED_TAB_MAX_MS = 80

const CURVE_FALLBACK = snappy

function finiteOr(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/**
 * Resolve tab-local motion for a surface.
 * - full: configured tabGeometryMs (default 170), curve from options.curveName or tabCurve
 * - reduced: duration clamped to 80ms, structural reflow still snaps via caller's
 *   effectiveMotion check; tab-local pill/slide still animates at the clamped duration
 * - instant/none: duration 0, snap = true
 *
 * options.curveName lets a surface keep its content slide curve authoritative
 * (for example the workspace slide curve). options.hoverMs overrides hover timing.
 */
export function resolveTabMotion(effectiveMotion, motionOptions = {}, options = {}) {
  const opts = motionOptions || {}
  const settingsDuration = Math.max(0, finiteOr(opts.tabGeometryMs, TAB_GEOMETRY_MS))
  const hoverBase = Math.max(0, finiteOr(opts.hoverMs, HOVER_MS))
  const liveDuration = treeOverrideActive('tabsMove', 'durationMs')
    ? evaluateTreeField('tabsMove', 'durationMs', { tabGeometryMs: settingsDuration, hoverMs: hoverBase })
    : treeOverrideActive('tabs', 'durationMs')
      ? evaluateTreeField('tabs', 'durationMs', { tabGeometryMs: settingsDuration, hoverMs: hoverBase })
      : null
  const configured = liveDuration == null ? settingsDuration : Math.max(0, liveDuration)
  const liveHover = treeOverrideActive('tabs', 'hoverMs')
    ? evaluateTreeField('tabs', 'hoverMs', { tabGeometryMs: settingsDuration, hoverMs: hoverBase })
    : null
  const resolvedHover = liveHover == null ? hoverBase : Math.max(0, liveHover)
  const curveSource = options.curveName ?? opts.tabCurve ?? 'snappy'
  const curveName = canonicalCurveName(curveSource)
  const curve = curveByName(curveName) || CURVE_FALLBACK
  const reduced = effectiveMotion === 'reduced'
  const instant = effectiveMotion === 'instant' || effectiveMotion === 'none'
  let durationMs = configured
  if (instant) durationMs = 0
  else if (reduced) durationMs = Math.min(REDUCED_TAB_MAX_MS, configured)
  const snap = instant || durationMs <= 0
  const closeMs = snap ? 0 : Math.round(durationMs * 0.8)
  const hoverMs = effectiveMotion === 'full' ? (options.hoverMs != null ? Math.max(0, finiteOr(options.hoverMs, resolvedHover)) : resolvedHover) : 0
  return {
    durationMs,
    closeMs,
    curveName,
    curve,
    hoverMs,
    snap,
    reduced,
    instant
  }
}

export function sampleTabProgress(elapsedMs, durationMs, curve = snappy) {
  if (!(durationMs > 0)) return { raw: 1, eased: 1, done: true }
  const raw = Math.min(1, Math.max(0, elapsedMs / durationMs))
  const ease = typeof curve === 'function' ? curve : curveByName(curve)
  return { raw, eased: ease(raw), done: raw >= 1 }
}

export function lerp(from, to, t) {
  return from + (to - from) * t
}

export function tabCloseFrame(elapsedMs, durationMs, curve = snappy) {
  const { eased, done, raw } = sampleTabProgress(elapsedMs, durationMs, curve)
  return {
    raw,
    eased,
    done,
    opacity: 1 - eased,
    scale: 1 - TAB_CLOSE_SCALE_DELTA * eased
  }
}

export function tabEnterFrame(elapsedMs, durationMs, curve = snappy) {
  const { eased, done, raw } = sampleTabProgress(elapsedMs, durationMs, curve)
  return {
    raw,
    eased,
    done,
    opacity: eased,
    scale: lerp(TAB_ENTER_SCALE, 1, eased),
    translateX: lerp(-TAB_ENTER_OFFSET_PX, 0, eased)
  }
}

export function tabFlipFrame(dx, elapsedMs, durationMs, curve = snappy) {
  const { eased, done, raw } = sampleTabProgress(elapsedMs, durationMs, curve)
  return { raw, eased, done, dx: dx * (1 - eased) }
}

export function tabSlideFrame(elapsedMs, durationMs, curve = snappy, travelPx = 0, dir = 1) {
  const { eased, done, raw } = sampleTabProgress(elapsedMs, durationMs, curve)
  return {
    raw,
    eased,
    done,
    outgoingX: -dir * Math.max(0, travelPx) * eased || 0,
    travelPx: Math.max(0, travelPx)
  }
}

export function retireFrame(elapsedMs, durationMs, curve = snappy) {
  const { eased, done, raw } = sampleTabProgress(elapsedMs, durationMs, curve)
  return {
    raw,
    eased,
    done,
    opacity: 1 - eased,
    scale: lerp(1, RETIRE_SCALE, eased)
  }
}

export function recurveProgress(raw, curve = snappy) {
  const ease = typeof curve === 'function' ? curve : curveByName(curve)
  return ease(Math.min(1, Math.max(0, raw)))
}

/**
 * Shared clock-injected track for in-flight tab content slides.
 * Owns the paneId -> slide map, RAF loop, interruption and cleanup timers so
 * Stage and nested GroupContent run the same state machine (fixing the stuck
 * cleanup timer once instead of per surface).
 * All timing primitives are injected; callers pass their virtual-clock wrappers.
 */
export function createTabSlideTrack({
  now,
  requestFrame,
  cancelFrame,
  setTimeout,
  clearTimeout,
  onChange,
  onPublish,
  graceMs = TAB_SLIDE_CLEANUP_GRACE_MS
}) {
  let slides = new Map()
  let raf = 0
  const timers = new Map() // paneId -> timeout id

  function emit() {
    onChange?.(slides)
    onPublish?.(slides)
  }

  function clearTimer(paneId) {
    const id = timers.get(paneId)
    if (id !== undefined) {
      timers.delete(paneId)
      clearTimeout(id)
    }
  }

  function clear(paneId) {
    if (!slides.has(paneId)) return
    clearTimer(paneId)
    const next = new Map(slides)
    next.delete(paneId)
    slides = next
    emit()
  }

  function start({ paneId, fromViewId, toViewId, travelPx = 0, dir = 1, durationMs = 0, curveName = 'snappy', snap = false }) {
    if (!paneId || !fromViewId || !toViewId || fromViewId === toViewId) return false
    // Interruption immediately finishes any in-flight slide in this pane.
    clear(paneId)
    if (snap || !(durationMs > 0) || !(travelPx > 0)) return false
    const startedAt = now()
    const slide = {
      paneId,
      fromViewId,
      toViewId,
      travelPx,
      dir,
      outgoingPx: 0,
      startedAt,
      durationMs,
      curveName
    }
    const next = new Map(slides)
    next.set(paneId, slide)
    slides = next
    const timerId = setTimeout(() => {
      if (timers.get(paneId) === timerId) timers.delete(paneId)
      if (slides.get(paneId)?.startedAt === startedAt) clear(paneId)
    }, durationMs + graceMs)
    timers.set(paneId, timerId)
    emit()
    if (!raf) raf = requestFrame(step)
    return true
  }

  function step() {
    raf = 0
    const t = now()
    const next = new Map()
    let animating = false
    slides.forEach((slide, paneId) => {
      const frame = tabSlideFrame(t - slide.startedAt, slide.durationMs, slide.curveName, slide.travelPx, slide.dir)
      if (frame.done) {
        clearTimer(paneId)
        return
      }
      next.set(paneId, { ...slide, outgoingPx: frame.outgoingX })
      animating = true
    })
    if (next.size !== slides.size || animating) {
      slides = next
      emit()
    }
    if (animating) raf = requestFrame(step)
  }

  function stop() {
    if (raf) {
      cancelFrame(raf)
      raf = 0
    }
    for (const id of timers.values()) clearTimeout(id)
    timers.clear()
    if (slides.size > 0) {
      slides = new Map()
      emit()
    } else {
      onPublish?.(slides)
    }
  }

  return {
    get slides() {
      return slides
    },
    start,
    clear,
    step,
    stop
  }
}
