import { getRect, getVirtualClock } from '#platform'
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

const ROW_FLIP_EPS_PX = 1

/**
 * Interruptible SEased vertical pill + row FLIP controller for PrimarySidebar.
 * Shares the same duration/curve contract as the horizontal tab strip so
 * navigator selection glides and reorders feel identical on Qt and Web.
 */
export function createNavPillController(opts) {
  let pill = $state(null) // Rect | null (relative to listHost)
  let flipMap = $state(new Map()) // rowKey -> dy (px)

  let hostNode = null
  const rowNodes = new Map() // rowKey -> element
  const pillEased = createEasedRect({ x: 0, y: 0, w: 0, h: 0 })
  const rowFlipEased = new Map() // rowKey -> SEased (dy -> 0)
  let lastVisualY = new Map() // rowKey -> last visual y relative to host
  let lastHostW = 0
  let hasPill = false
  let raf = 0
  let syncTimer = 0
  let activeCurve = null

  function nowMs() {
    return getVirtualClock()?.now() ?? Date.now()
  }

  function cancelRaf() {
    if (raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }

  function clearSyncTimer() {
    if (syncTimer) {
      clearTimeout(syncTimer)
      syncTimer = 0
    }
  }

  function measureRelativeRect(node, hostRect) {
    if (!node || !hostRect) return null
    const r = getRect(node)
    if (!r || r.width <= 0 || r.height <= 0) return null
    return {
      x: r.x - hostRect.x,
      y: r.y - hostRect.y,
      w: r.width,
      h: r.height
    }
  }

  function step() {
    raf = 0
    const now = nowMs()
    const curve = opts.getMotion().curve || activeCurve
    let moving = false

    if (hasPill) {
      pill = sampleEasedRect(pillEased, now, curve)
      if (easedRectMoving(pillEased, now)) moving = true
    }

    if (rowFlipEased.size > 0) {
      const nextFlip = new Map()
      for (const [key, eased] of [...rowFlipEased.entries()]) {
        const dy = Math.round(easedValue(eased, now, curve) * 100) / 100
        if (easedMoving(eased, now) && Math.abs(dy) >= 0.05) {
          nextFlip.set(key, dy)
          moving = true
        } else {
          rowFlipEased.delete(key)
        }
      }
      flipMap = nextFlip
    } else if (flipMap.size > 0) {
      flipMap = new Map()
    }

    if (moving) raf = requestAnimationFrame(step)
  }

  function syncNow() {
    syncTimer = 0
    if (!hostNode) return
    const hostRect = getRect(hostNode)
    if (!hostRect || hostRect.width <= 0) return

    const motion = opts.getMotion()
    const dur = Math.max(1, motion.durationMs)
    const curve = motion.curve
    activeCurve = curve
    const now = nowMs()

    const resized = lastHostW > 0 && Math.abs(hostRect.width - lastHostW) > 0.5
    lastHostW = hostRect.width
    const snap = motion.snap || resized

    // 1. Measure current layout Y of every mounted row (strip any active flipDy).
    const nextLayoutY = new Map()
    const nextRowRects = new Map()
    rowNodes.forEach((node, key) => {
      const rel = measureRelativeRect(node, hostRect)
      if (!rel) return
      const curDy = flipMap.get(key) ?? 0
      const layoutY = rel.y - curDy
      nextLayoutY.set(key, layoutY)
      nextRowRects.set(key, { x: rel.x, y: layoutY, w: rel.w, h: rel.h })
    })

    // 2. Vertical FLIP for rows whose layout Y shifted (reorder, pin/unpin, collapse).
    let moving = false
    if (snap) {
      rowFlipEased.clear()
      if (flipMap.size > 0) flipMap = new Map()
    } else if (lastVisualY.size > 0) {
      const nextFlip = new Map()
      nextLayoutY.forEach((newY, key) => {
        const prevY = lastVisualY.get(key)
        if (prevY === undefined) return
        const delta = prevY - newY
        if (Math.abs(delta) >= ROW_FLIP_EPS_PX) {
          const e = createEased(delta)
          aimEased(e, 0, now, dur, curve, false, 0.05)
          rowFlipEased.set(key, e)
          nextFlip.set(key, Math.round(delta * 100) / 100)
          moving = true
        } else if (rowFlipEased.has(key)) {
          const e = rowFlipEased.get(key)
          if (easedMoving(e, now)) {
            const dy = Math.round(easedValue(e, now, curve) * 100) / 100
            if (Math.abs(dy) >= 0.05) {
              nextFlip.set(key, dy)
              moving = true
            } else {
              rowFlipEased.delete(key)
            }
          } else {
            rowFlipEased.delete(key)
          }
        }
      })
      for (const key of [...rowFlipEased.keys()]) {
        if (!nextLayoutY.has(key)) rowFlipEased.delete(key)
      }
      flipMap = nextFlip
    }

    // Snapshot current visual Y (layoutY + active flipDy) for future interruptions.
    const nextVisualY = new Map()
    nextLayoutY.forEach((layoutY, key) => {
      nextVisualY.set(key, layoutY + (flipMap.get(key) ?? 0))
    })
    lastVisualY = nextVisualY

    // 3. Sliding active-row highlight pill.
    const activeKey = opts.getActiveKey()
    const target = activeKey ? nextRowRects.get(activeKey) ?? null : null
    if (!target) {
      hasPill = false
      pill = null
    } else if (!hasPill || snap) {
      hasPill = true
      aimEasedRect(pillEased, target, now, 0, curve, true)
      pill = { ...target }
    } else {
      if (aimEasedRect(pillEased, target, now, dur, curve, false)) moving = true
      pill = sampleEasedRect(pillEased, now, curve)
    }

    if (moving) {
      if (!raf) raf = requestAnimationFrame(step)
    } else if (!easedRectMoving(pillEased, now) && rowFlipEased.size === 0) {
      cancelRaf()
    }
  }

  function scheduleSync() {
    clearSyncTimer()
    syncTimer = setTimeout(syncNow, 0)
  }

  function attachHost(node) {
    hostNode = node
    scheduleSync()
    return () => {
      if (hostNode === node) hostNode = null
    }
  }

  function attachRow(key) {
    return (node) => {
      rowNodes.set(key, node)
      return () => {
        if (rowNodes.get(key) === node) rowNodes.delete(key)
      }
    }
  }

  function destroy() {
    clearSyncTimer()
    cancelRaf()
    rowNodes.clear()
    rowFlipEased.clear()
    lastVisualY.clear()
  }

  return {
    get pill() { return pill },
    flipDy(key) { return flipMap.get(key) ?? 0 },
    attachHost,
    attachRow,
    scheduleSync,
    destroy
  }
}
