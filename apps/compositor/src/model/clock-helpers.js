/**
 * Clock and tracked-timer helpers supporting an optional virtual clock
 * (used for deterministic keyframe capture in tests, headless clip recording,
 * and real timers at runtime).
 */
import { getVirtualClock } from '#platform'

export function createClock(getClock) {
  const pendingTimers = new Set()
  const resolveClock = () => getClock?.() || getVirtualClock()

  const nowMs = () => {
    const clock = resolveClock()
    return clock && typeof clock.now === 'function' ? clock.now() : Date.now()
  }
  const requestFrame = (cb) => {
    const clock = resolveClock()
    return clock && typeof clock.requestAnimationFrame === 'function'
      ? clock.requestAnimationFrame(cb)
      : requestAnimationFrame(cb)
  }
  const cancelFrame = (id) => {
    const clock = resolveClock()
    return clock && typeof clock.cancelAnimationFrame === 'function'
      ? clock.cancelAnimationFrame(id)
      : cancelAnimationFrame(id)
  }
  const setTimeoutFn = (fn, ms) => {
    const clock = resolveClock()
    return clock && typeof clock.setTimeout === 'function' ? clock.setTimeout(fn, ms) : setTimeout(fn, ms)
  }
  const clearTimeoutFn = (id) => {
    const clock = resolveClock()
    return clock && typeof clock.clearTimeout === 'function' ? clock.clearTimeout(id) : clearTimeout(id)
  }
  const scheduleTimer = (fn, ms) => {
    const id = setTimeoutFn(() => {
      pendingTimers.delete(id)
      fn()
    }, ms)
    pendingTimers.add(id)
    return id
  }
  const cancelTimer = (id) => {
    clearTimeoutFn(id)
    pendingTimers.delete(id)
  }
  const clearTimers = () => {
    const ids = [...pendingTimers]
    for (let i = 0; i < ids.length; i++) clearTimeoutFn(ids[i])
    pendingTimers.clear()
  }

  return {
    nowMs,
    requestFrame,
    cancelFrame,
    setTimeout: setTimeoutFn,
    clearTimeout: clearTimeoutFn,
    scheduleTimer,
    cancelTimer,
    clearTimers
  }
}
