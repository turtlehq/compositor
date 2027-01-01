import {
  buildNodeParentMap,
  collectTabViewIds,
  ensureTabGroupIds,
  findPaneById,
  findTabGroupForViewId,
  paneMidpoint
} from '../../src/vendor/horizon-core.js'

export { findPaneById }

export function collectGroupSubtreeIds(groupId, groupLayouts, out = new Set()) {
  if (!groupId || out.has(groupId)) return out
  if (!groupLayouts[groupId]) return out
  out.add(groupId)
  const gcfg = groupLayouts[groupId]
  if (gcfg?.root) {
    const tabs = collectTabViewIds(gcfg)
    for (let i = 0; i < tabs.length; i++) {
      if (groupLayouts[tabs[i]]) collectGroupSubtreeIds(tabs[i], groupLayouts, out)
    }
  }
  return out
}

export function locateView(viewId, config, groupLayouts) {
  if (config?.root) {
    const grp = findTabGroupForViewId(config.root, viewId)
    if (grp) return { groupId: null, paneId: grp.id, tabId: viewId }
  }
  for (const gid of Object.keys(groupLayouts ?? {})) {
    const gcfg = groupLayouts[gid]
    if (!gcfg?.root) continue
    const grp = findTabGroupForViewId(gcfg.root, viewId)
    if (grp) return { groupId: gid, paneId: grp.id, tabId: viewId }
  }
  return null
}

export function insertTabsIntoConfig(cfg, targetPaneId, hoverKind, side, tabIndex, tabIds, activeTabId) {
  if (!cfg?.root) return false
  const dest = findPaneById(cfg.root, targetPaneId)
  if (!dest) return false
  const activeIdx = Math.max(0, tabIds.indexOf(activeTabId))
  if (hoverKind === 'edge' && side) {
    const splitDirection = side === 'left' || side === 'right' ? 'horizontal' : 'vertical'
    const isAfter = side === 'right' || side === 'bottom'
    const newPane = { tabs: [...tabIds], activeTabIndex: activeIdx }
    const parentMap = buildNodeParentMap(cfg.root)
    const parent = parentMap.get(dest)
    if (parent) {
      if (parent.parent.direction === splitDirection) {
        const idx = parent.index + (isAfter ? 1 : 0)
        parent.parent.views.splice(idx, 0, newPane)
        parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent))
      } else {
        parent.parent.views[parent.index] = {
          direction: splitDirection,
          views: isAfter ? [dest, newPane] : [newPane, dest],
          splitPoints: [0.5]
        }
      }
    } else {
      cfg.root = {
        direction: splitDirection,
        views: isAfter ? [dest, newPane] : [newPane, dest],
        splitPoints: [0.5]
      }
    }
    ensureTabGroupIds(cfg.root)
    return true
  }
  const rawInsert = hoverKind === 'tabbar' && tabIndex !== undefined && tabIndex !== null ? tabIndex : dest.tabs.length
  const insertAt = Math.max(0, Math.min(rawInsert, dest.tabs.length))
  dest.tabs.splice(insertAt, 0, ...tabIds)
  dest.activeTabIndex = insertAt + activeIdx
  if (dest.tabs.length > 1 && dest.grouped === false) delete dest.grouped
  ensureTabGroupIds(cfg.root)
  return true
}
