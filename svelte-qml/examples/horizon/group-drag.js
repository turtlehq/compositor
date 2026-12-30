// Pure helpers for whole-group top-bar drag and keyboard group moves.
// Works on Horizon LayoutConfig trees; leaves original pane objects intact where
// possible so Stage's cached pane config references stay live.
/** Payload used to drag every tab in a pane/group as one unit. */
export function groupDragPayload(pane) {
  const tabs = Array.isArray(pane?.config?.tabs) ? [...pane.config.tabs] : []
  const activeIdx = Math.max(0, Math.min(tabs.length - 1, pane?.config?.activeTabIndex ?? 0))
  return {
    sourceGroup: pane.config,
    tabIds: tabs,
    activeTabId: tabs[activeIdx] ?? null,
    isGroupDrag: true
  }
}

/** True when moving a whole pane into a nested target would create a cycle. */
export function isInvalidGroupTarget(sourceGroup, targetPane, groupLayouts = {}) {
  if (!targetPane) return false
  if (targetPane.groupId) return true
  return targetPane.config === sourceGroup
}

function findParentSplit(node, pane, parent = null, index = -1) {
  if (!node) return null
  if (Array.isArray(node.tabs)) return node === pane ? { parent, index } : null
  if (Array.isArray(node.views)) {
    for (let i = 0; i < node.views.length; i++) {
      const hit = findParentSplit(node.views[i], pane, node, i)
      if (hit) return hit
    }
  }
  return null
}

/** Keyboard fallback: swap a pane group with its adjacent sibling in the parent split. */
export function moveGroupInConfig(config, paneId, dir) {
  if (!config?.root || !paneId) return { changed: false, config }
  const pane = findPaneById(config.root, paneId)
  if (!pane) return { changed: false, config }
  const found = findParentSplit(config.root, pane)
  if (!found?.parent) return { changed: false, config }
  const parent = found.parent
  const nextIndex = found.index + dir
  if (nextIndex < 0 || nextIndex >= parent.views.length) return { changed: false, config }
  const tmp = parent.views[found.index]
  parent.views[found.index] = parent.views[nextIndex]
  parent.views[nextIndex] = tmp
  return { changed: true, config }
}

function findPaneById(node, id) {
  if (!node) return null
  if (Array.isArray(node.tabs)) return node.id === id ? node : null
  if (Array.isArray(node.views)) {
    for (let i = 0; i < node.views.length; i++) {
      const hit = findPaneById(node.views[i], id)
      if (hit) return hit
    }
  }
  return null
}
