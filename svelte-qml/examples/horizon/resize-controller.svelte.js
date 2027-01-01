import { getRect, pointOf, releasePointerCapture, setPointerCapture } from '#platform'
import {
  applySplitRatio,
  equalizeSplitRatio,
  nudgeSplitRatio,
  PANE_KEYBOARD_NUDGE_STEP,
  pointerToSplitRatio
} from '../../src/vendor/horizon-core.js'
import { applyJunctionResize, equalizeJunction, nudgeJunction } from './junctions.js'

/**
 * Shared resizer and omnidirectional junction pointer/keyboard controller
 * across Stage.svelte and GroupContent.svelte.
 */
export function createResizeController(opts) {
  let activeResizerId = $state(null)
  let resizeState = null
  let activeJunctionId = $state(null)
  let junctionState = null

  function onResizerDown(ev, rz) {
    opts.onBeforeDown?.()
    activeResizerId = rz.id
    const target = ev.currentTarget
    resizeState = { rz, target, pointerId: ev.pointerId }
    setPointerCapture(target, ev.pointerId)
  }

  function onResizerMove(ev, rz) {
    const rootNode = opts.getRootNode()
    if (!rootNode) return
    if (!resizeState) {
      opts.onHoverMove?.(ev, rz)
      return
    }
    if (resizeState.rz.id !== rz.id) return
    const rr = getRect(rootNode)
    const pt = pointOf(ev)
    const isHoriz = rz.direction === 'horizontal'
    const pos = isHoriz ? pt.x - rr.x : pt.y - rr.y
    const nextRatio = pointerToSplitRatio(rz, pos, opts.getGap())
    const res = applySplitRatio(rz.split, rz.index, nextRatio, {
      min: rz.minRatio,
      max: rz.maxRatio
    })
    if (res.changed) opts.onLiveResize()
  }

  function onResizerLeave(rz) {
    if (resizeState) return
    opts.onHoverLeave?.(rz)
  }

  function onResizerUp() {
    if (!resizeState) return
    const { target, pointerId } = resizeState
    resizeState = null
    activeResizerId = null
    releasePointerCapture(target, pointerId)
    opts.onPointerEnd?.()
  }

  function onResizerDoubleClick(rz) {
    const nextRatio = equalizeSplitRatio(rz)
    const res = applySplitRatio(rz.split, rz.index, nextRatio, {
      min: rz.minRatio,
      max: rz.maxRatio
    })
    if (res.changed) opts.onEqualize()
  }

  function onResizerKeyDown(ev, rz) {
    const dec = rz.direction === 'horizontal' ? 'ArrowLeft' : 'ArrowUp'
    const inc = rz.direction === 'horizontal' ? 'ArrowRight' : 'ArrowDown'
    if (ev.key !== dec && ev.key !== inc) return
    ev.preventDefault?.()
    const delta = ev.key === dec ? -PANE_KEYBOARD_NUDGE_STEP : PANE_KEYBOARD_NUDGE_STEP
    const nextRatio = nudgeSplitRatio(rz, delta)
    const res = applySplitRatio(rz.split, rz.index, nextRatio, {
      min: rz.minRatio,
      max: rz.maxRatio
    })
    if (res.changed) opts.onLiveResize()
  }

  function onJunctionDown(ev, j) {
    opts.onBeforeDown?.()
    activeJunctionId = j.id
    const target = ev.currentTarget
    junctionState = { j, target, pointerId: ev.pointerId }
    setPointerCapture(target, ev.pointerId)
  }

  function onJunctionMove(ev, j) {
    const rootNode = opts.getRootNode()
    if (!junctionState || junctionState.j.id !== j.id || !rootNode) return
    const rr = getRect(rootNode)
    const pt = pointOf(ev)
    if (applyJunctionResize(j, pt.x - rr.x, pt.y - rr.y, opts.getGap())) {
      opts.onLiveResize()
    }
  }

  function onJunctionUp() {
    if (!junctionState) return
    const { target, pointerId } = junctionState
    junctionState = null
    activeJunctionId = null
    releasePointerCapture(target, pointerId)
    opts.onPointerEnd?.()
  }

  function onJunctionDoubleClick(j) {
    if (equalizeJunction(j)) opts.onEqualize()
  }

  function onJunctionKeyDown(ev, j) {
    if (!nudgeJunction(j, ev.key, Boolean(ev.shiftKey), PANE_KEYBOARD_NUDGE_STEP)) return
    ev.preventDefault?.()
    opts.onLiveResize()
  }

  return {
    get activeResizerId() {
      return activeResizerId
    },
    get activeJunctionId() {
      return activeJunctionId
    },
    get isResizing() {
      return Boolean(resizeState)
    },
    get isJunctionActive() {
      return Boolean(junctionState)
    },
    get isAnyActive() {
      return Boolean(resizeState || junctionState)
    },
    onResizerDown,
    onResizerMove,
    onResizerLeave,
    onResizerUp,
    onResizerDoubleClick,
    onResizerKeyDown,
    onJunctionDown,
    onJunctionMove,
    onJunctionUp,
    onJunctionDoubleClick,
    onJunctionKeyDown
  }
}
