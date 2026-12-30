// Pure helpers for the hover-dwell insert affordance.
//
// Hovering a pane gutter (or a gap between tabs) for INSERT_DWELL_MS arms a
// small `+` button. These helpers keep the layout mutation and hit-testing
// rules out of the Svelte component so they are parity-testable on Node.
import {
  cloneConfig,
  computeLayoutRects,
  ensureTabGroupIds,
  findTabGroupForViewId
} from '../../src/vendor/horizon-core.js'

export const INSERT_DWELL_MS = 3000
export const INSERT_SLOP_PX = 4
export const INSERT_TAB_GAP_BAND_PX = 4
export const INSERT_PANE_RATIO = 0.25

/** Parse a resizer id like `rz:r.0:1` into its split-tree path and split index. */
export function parseResizerId(id) {
  if (typeof id !== 'string') return null
  const match = /^rz:([^:]+):(\d+)$/.exec(id)
  if (!match) return null
  return { path: match[1], index: Number(match[2]) }
}

function splitAtPath(root, path) {
  const parts = path.split('.')
  if (parts[0] !== 'r') return null
  let node = root
  for (let i = 1; i < parts.length; i++) {
    const childIndex = Number(parts[i])
    if (!Number.isInteger(childIndex) || !Array.isArray(node?.views)) return null
    node = node.views[childIndex]
  }
  return node
}

/**
 * Insert a new single-tab pane into an existing gutter, without changing the
 * split tree's direction or nesting. The new pane takes an equal share from
 * the two panes on either side of the gutter, so the original gutter stays
 * centred inside the inserted pane.
 *
 * Returns `{ config, newViewId, newPaneId, path, direction, splitIndex }` or
 * `null` when the resizer id no longer matches a valid split.
 */
export function insertPaneAtGutter(config, resizerId, newViewId, options = {}) {
  if (!config?.root || !newViewId) return null
  const parsed = parseResizerId(resizerId)
  if (!parsed) return null
  const next = cloneConfig(config)
  const split = splitAtPath(next.root, parsed.path)
  if (!split || !Array.isArray(split.views) || !Array.isArray(split.splitPoints)) return null
  const index = parsed.index
  if (!Number.isInteger(index) || index < 0 || index >= split.views.length - 1) return null
  if (split.splitPoints.length !== split.views.length - 1 || index >= split.splitPoints.length) return null
  const boundary = Number(split.splitPoints[index])
  const leftBound = index === 0 ? 0 : Number(split.splitPoints[index - 1])
  const rightBound = index === split.splitPoints.length - 1 ? 1 : Number(split.splitPoints[index + 1])
  const leftW = boundary - leftBound
  const rightW = rightBound - boundary
  if (!(leftW > 0) || !(rightW > 0)) return null
  const targetRatio = Number.isFinite(options.ratio)
    ? Math.max(0.02, Math.min(0.8, Number(options.ratio)))
    : INSERT_PANE_RATIO
  const half = Math.min(targetRatio / 2, leftW / 2, rightW / 2)
  if (!(half > 0)) return null
  split.views.splice(index + 1, 0, { tabs: [newViewId], activeTabIndex: 0 })
  split.splitPoints.splice(index, 1, boundary - half, boundary + half)
  ensureTabGroupIds(next.root, config.root)
  const newPane = findTabGroupForViewId(next.root, newViewId)
  return {
    config: next,
    newViewId,
    newPaneId: newPane?.id ?? null,
    path: parsed.path,
    direction: split.direction,
    splitIndex: index + 1
  }
}

/** True when inserting at this gutter still keeps every pane above its minimum size. */
export function canInsertPaneAtGutter(config, resizerId, viewport, options = {}) {
  const probe = insertPaneAtGutter(config, resizerId, '__insert_probe__', options)
  if (!probe) return false
  if (!viewport || !(Number(viewport.width) > 0) || !(Number(viewport.height) > 0)) return false
  const minPaneW = Number.isFinite(Number(options.minPaneW)) ? Math.max(0, Number(options.minPaneW)) : 0
  const minPaneH = Number.isFinite(Number(options.minPaneH)) ? Math.max(0, Number(options.minPaneH)) : 0
  const solved = computeLayoutRects(probe.config.root, viewport, {
    gap: options.gap,
    outerPadding: options.outerPadding,
    minPaneW,
    minPaneH
  })
  return solved.paneList.every((pane) => pane.w + 0.5 >= minPaneW && pane.h + 0.5 >= minPaneH)
}

/**
 * Find the tab boundary under a stage-local point. Only the gap between two
 * adjacent, visible tabs is live; the band extends slightly over each tab
 * edge so the 4px gutter is not a pixel-hunting target.
 */
export function tabGapInsertion(point, stripRect, tabRects, options = {}) {
  if (!point || !stripRect || !Array.isArray(tabRects) || tabRects.length < 2) return null
  if (point.y < stripRect.y || point.y > stripRect.y + stripRect.h) return null
  const band = Number.isFinite(options.band) ? Math.max(0, Number(options.band)) : INSERT_TAB_GAP_BAND_PX
  let best = null
  let bestDist = Infinity
  for (let i = 0; i < tabRects.length - 1; i++) {
    const a = tabRects[i]
    const b = tabRects[i + 1]
    if (!a || !b) continue
    const gapStart = a.x + a.w
    const gapEnd = b.x
    const mid = (gapStart + gapEnd) / 2
    if (mid < stripRect.x - 0.5 || mid > stripRect.x + stripRect.w + 0.5) continue
    if (point.x < gapStart - band || point.x > gapEnd + band) continue
    const dist = Math.abs(point.x - mid)
    if (dist > bestDist) continue
    bestDist = dist
    best = {
      index: i + 1,
      x: mid,
      y: stripRect.y + stripRect.h / 2,
      gapStart,
      gapEnd
    }
  }
  return best
}

/** True while the pointer is still inside the dwell anchor's movement slop. */
export function withinDwellSlop(current, key, point, slop = INSERT_SLOP_PX) {
  if (!current || current.key !== key || !point) return false
  const dx = point.x - current.anchorX
  const dy = point.y - current.anchorY
  return Math.hypot(dx, dy) <= slop
}
