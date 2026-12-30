import { nodeConfigType, nodeContainsViewId } from '../../src/vendor/horizon-core.js'

/** Whether this layout config currently has a pane in fullscreen mode. */
export function paneFullscreenActive(config) {
  return Boolean(config?.root && config.maximizedView && config.maximizeMode === 'pane')
}

function findPaneNodeContaining(node, viewId, groupLayouts) {
  if (!node) return null
  if (nodeConfigType(node) === 'tabGroup') {
    return nodeContainsViewId(node, viewId, groupLayouts) ? node : null
  }
  for (const child of node.views ?? []) {
    const found = findPaneNodeContaining(child, viewId, groupLayouts)
    if (found) return found
  }
  return null
}

/**
 * Root node to solve for the stage. In pane fullscreen mode only the split
 * subtree (tab group) containing the maximized view is laid out; the rest of
 * the workspace stays in the config and returns when fullscreen exits.
 */
export function effectivePaneRoot(config, groupLayouts) {
  if (!paneFullscreenActive(config)) return config?.root ?? null
  return findPaneNodeContaining(config.root, config.maximizedView, groupLayouts) ?? config.root
}
