import {
  buildNodeParentMap,
  cloneConfig,
  ensureTabGroupIds,
  findFirstTabGroup,
  findPaneById,
  nodeConfigType,
} from '@turtle.tech/compositor'
import { insertTabsIntoConfig } from './layout-ops.js'

function tabGroupFromNode(node) {
  if (!node) return null
  if (nodeConfigType(node) === 'tabGroup') return node
  if (nodeConfigType(node) === 'split') {
    for (let i = 0; i < node.views.length; i++) {
      const pane = tabGroupFromNode(node.views[i])
      if (pane) return pane
    }
  }
  return null
}

/**
 * Capture where a pinned tab lived before it leaves the workspace grid.
 * When the pane empties on pin, compositor-core collapses that pane; splitHint
 * records the neighbor edge so unpin can recreate the slot.
 */
export function capturePinRestoreSlot(viewId, config, groupLayouts, locateViewFn) {
  const loc = locateViewFn(viewId)
  if (!loc) return null
  const root = loc.groupId ? groupLayouts[loc.groupId]?.root : config?.root
  if (!root) return null
  const pane = findPaneById(root, loc.paneId)
  if (!pane) return null
  const tabIndex = Math.max(0, pane.tabs.indexOf(viewId))
  const parentMap = buildNodeParentMap(root)
  const entry = parentMap.get(pane)
  let splitHint = null
  if (entry && entry.parent.views.length > 1) {
    const idx = entry.index
    const horiz = entry.parent.direction === 'horizontal'
    const hasBefore = idx > 0
    const neighborNode = hasBefore ? entry.parent.views[idx - 1] : entry.parent.views[idx + 1]
    const neighborPane = tabGroupFromNode(neighborNode)
    if (neighborPane?.id) {
      splitHint = {
        neighborPaneId: neighborPane.id,
        side: hasBefore ? (horiz ? 'right' : 'bottom') : horiz ? 'left' : 'top',
      }
    }
  }
  return {
    paneId: loc.paneId,
    groupId: loc.groupId ?? null,
    tabIndex,
    splitHint,
  }
}

function spliceTabIntoPane(pane, viewId, tabIndex) {
  const at = Math.max(0, Math.min(tabIndex, pane.tabs.length))
  pane.tabs.splice(at, 0, viewId)
  pane.activeTabIndex = at
  if (pane.tabs.length > 1 && pane.grouped === false) delete pane.grouped
}

/**
 * Put `viewId` back into workspace or group layout using a stored restore slot.
 * Returns the slot on success (for morph targets), or null when restore failed.
 */
export function restorePinnedViewAtSlot(slot, viewId, config, groupLayouts, onGroupConfigChange) {
  if (!slot || !viewId) return null

  if (slot.groupId) {
    const gcfg = groupLayouts[slot.groupId]
    if (!gcfg?.root) return null
    const next = cloneConfig(gcfg)
    let pane = findPaneById(next.root, slot.paneId)
    if (!pane && slot.splitHint) {
      if (
        !insertTabsIntoConfig(
          next,
          slot.splitHint.neighborPaneId,
          'edge',
          slot.splitHint.side,
          slot.tabIndex,
          [viewId],
          viewId,
        )
      ) {
        return null
      }
      ensureTabGroupIds(next.root, gcfg.root)
      onGroupConfigChange(slot.groupId, next)
      return slot
    }
    if (!pane) return null
    spliceTabIntoPane(pane, viewId, slot.tabIndex)
    ensureTabGroupIds(next.root, gcfg.root)
    onGroupConfigChange(slot.groupId, next)
    return slot
  }

  const prev = config.root
  const next = cloneConfig(config)
  if (!next.root) {
    next.root = { id: slot.paneId, tabs: [viewId], activeTabIndex: 0 }
    return { slot, config: next }
  }
  let pane = findPaneById(next.root, slot.paneId)
  if (!pane && slot.splitHint) {
    if (
      !insertTabsIntoConfig(
        next,
        slot.splitHint.neighborPaneId,
        'edge',
        slot.splitHint.side,
        slot.tabIndex,
        [viewId],
        viewId,
      )
    ) {
      return null
    }
    ensureTabGroupIds(next.root, prev)
    return { slot, config: next }
  }
  if (!pane) {
    const anchor = findFirstTabGroup(next.root)
    if (!anchor) return null
    spliceTabIntoPane(anchor, viewId, slot.tabIndex)
    ensureTabGroupIds(next.root, prev)
    return { slot, config: next }
  }
  spliceTabIntoPane(pane, viewId, slot.tabIndex)
  ensureTabGroupIds(next.root, prev)
  return { slot, config: next }
}