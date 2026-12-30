// Pure prospective-layout helper for whole-pane drag previews.
// Clones the workspace config, applies the drop to the clone, and returns the
// resulting rects for every pane that already exists, so the stage can move the
// other windows out of the way while the dragged pane floats in the chassis.
import {
  cloneConfig,
  commitDropHover,
  computeLayoutRects,
  ensureTabGroupIds,
} from '../../src/vendor/horizon-core.js'

function findNodeById(node, id) {
  if (!node) return null
  if (Array.isArray(node.tabs)) return node.id === id ? node : null
  if (Array.isArray(node.views)) {
    for (let i = 0; i < node.views.length; i++) {
      const hit = findNodeById(node.views[i], id)
      if (hit) return hit
    }
  }
  return null
}

/**
 * Compute the post-drop rects of the remaining panes for an outer-pane group
 * drag over another outer pane's edge or center.
 *
 * Returns `null` when the hover is not a previewable group drop. The returned
 * `targets` map excludes the dragged source pane (it is represented by the
 * floating chassis instead).
 */
export function computeGroupDragPreview({
  config,
  sourcePaneId,
  hover,
  tabIds,
  activeTabId,
  layoutSize,
  layoutOpts,
}) {
  if (!config?.root || !sourcePaneId || !hover || hover.blocked) return null
  if (!hover.pane || hover.pane.groupId) return null
  if (hover.kind !== 'edge' && hover.kind !== 'center') return null
  if (!Array.isArray(tabIds) || tabIds.length === 0) return null

  const preview = cloneConfig(config)
  const clonedSource = findNodeById(preview.root, sourcePaneId)
  const clonedDest = findNodeById(preview.root, hover.pane.id)
  if (!clonedSource || !clonedDest || clonedSource === clonedDest) return null

  const previewHover = {
    ...hover,
    blocked: false,
    pane: { ...hover.pane, config: clonedDest },
  }
  const res = commitDropHover({
    config: preview,
    source: clonedSource,
    hover: previewHover,
    tabIds: [...tabIds],
    activeTabId,
  })
  if (!res.committed || !preview.root) return null

  ensureTabGroupIds(preview.root, config.root)
  const next = computeLayoutRects(preview.root, layoutSize, layoutOpts)
  const targets = new Map()
  let ghostRect = null
  for (let i = 0; i < next.paneList.length; i++) {
    const pane = next.paneList[i]
    const rect = { x: pane.x, y: pane.y, w: pane.w, h: pane.h }
    if (pane.config.tabs.includes(activeTabId)) ghostRect = rect
    if (pane.id === sourcePaneId) continue
    targets.set(pane.id, rect)
  }
  if (!ghostRect) return null
  return { targets, ghostRect }
}
