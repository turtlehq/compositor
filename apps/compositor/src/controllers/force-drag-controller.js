// Mac Force Touch drag over the stage. A deep click picks up the pane under the
// pointer (or releases an already-armed tab/grip drag), then normal tab drag
// move/up handlers drop it. Mirrors Linux hypr-force-drag: one trigger per
// press, and the drag holds until pointer up even if pressure relaxes.
import { getRect, pointOf, releasePointerCapture, setPointerCapture } from '#platform'
import { tick as hapticTick } from '@turtle/svelte-qml/haptics.js'
import { createForceDrag, onDeepPress, onDeepRelease } from '@turtle/svelte-qml/force-touch.js'
import { groupDragPayload } from '../motion/group-drag.js'

export function createForceDragController(deps) {
  let candidate = null
  let bodyDrag = false
  let captureNode = null
  const drag = createForceDrag({ onStart: (info) => start(info) })
  const offDeep = onDeepPress(() => {
    if (candidate) drag.pressure(1, 2)
  })
  const offRelease = onDeepRelease(() => drag.pressure(0, 0))

  function paneAt(x, y) {
    for (const pane of deps.panes()) {
      const clip = deps.clip(pane)
      const px = clip ? clip.x : pane.x
      const py = clip ? clip.y : pane.y
      const pw = clip ? clip.w : pane.w
      const ph = clip ? clip.h : pane.h
      if (x >= px && x <= px + pw && y >= py && y <= py + ph) return pane
    }
    return null
  }

  function start(info) {
    const node = deps.node()
    if (!candidate || !node) return
    const existing = deps.drag()
    if (existing) {
      if (existing.active) return
      deps.setDrag({ ...existing, active: true })
      hapticTick('force')
      return
    }
    const pane = candidate
    if (pane.config.locked) return
    const payload = groupDragPayload(pane)
    const stageRect = getRect(node)
    const px = info.x - stageRect.x
    const py = info.y - stageRect.y
    bodyDrag = true
    captureNode = node
    setPointerCapture(node)
    deps.setDrag({
      sourceKind: 'outer',
      sourceGroupId: null,
      sourcePaneId: pane.id,
      sourceGroup: pane.config,
      tabIds: payload.tabIds,
      activeTabId: payload.activeTabId ?? (pane.config.tabs[pane.config.activeTabIndex] ?? ''),
      isGroupDrag: true,
      startX: info.x,
      startY: info.y,
      px,
      py,
      grabOffsetX: px - pane.x,
      grabOffsetY: py - pane.y,
      active: true,
      hover: null,
      lastClientX: info.x,
      lastClientY: info.y,
    })
    hapticTick('force')
  }

  function pointerDown(ev) {
    deps.disarm()
    candidate = null
    bodyDrag = false
    const node = deps.node()
    if (!node || deps.busy()) {
      drag.reset()
      return
    }
    const r = getRect(node)
    const c = pointOf(ev)
    const pane = paneAt(c.x - r.x, c.y - r.y)
    if (!pane || pane.config.locked) {
      drag.reset()
      return
    }
    candidate = pane
    drag.pointerDown(c.x, c.y)
  }

  function pointerMove(ev) {
    if (bodyDrag) {
      deps.move(ev)
      return
    }
    if (!candidate) return
    const c = pointOf(ev)
    drag.pointerMove(c.x, c.y)
  }

  function pointerUp() {
    drag.pointerUp()
    candidate = null
    if (bodyDrag) {
      bodyDrag = false
      deps.up()
    }
  }

  function cancel() {
    if (captureNode) {
      releasePointerCapture(captureNode)
      captureNode = null
    }
    bodyDrag = false
    candidate = null
    drag.reset()
  }

  return {
    pointerDown,
    pointerMove,
    pointerUp,
    cancel,
    dispose() {
      offDeep()
      offRelease()
      cancel()
    },
  }
}
