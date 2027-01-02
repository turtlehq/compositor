// Workspace-flattened tab slot list and moves (TRL-53). Pure; Qt + web share this path.
import {
  cloneConfig,
  computeLayoutRects,
  ensureTabGroupIds,
  findPaneById,
  removeViewFromLayout
} from '@turtle.tech/compositor'
import { insertTabsIntoConfig, locateView } from './layout-ops.js'

const DEFAULT_VIEWPORT = { width: 1024, height: 680 }

function orderedPanesFromRoot(root, viewport = DEFAULT_VIEWPORT) {
  if (!root) return []
  const { paneList } = computeLayoutRects(root, viewport)
  return paneList.slice().sort((a, b) => a.x - b.x || a.y - b.y)
}

function expandPaneTabs(paneConfig, scope, groupId, groupLayouts, out) {
  const tabs = paneConfig.tabs || []
  for (let ti = 0; ti < tabs.length; ti++) {
    const tabId = tabs[ti]
    const nested = groupLayouts && groupLayouts[tabId]
    if (nested && nested.root) {
      const innerPanes = orderedPanesFromRoot(nested.root)
      for (let pi = 0; pi < innerPanes.length; pi++) {
        expandPaneTabs(innerPanes[pi].config, 'group', tabId, groupLayouts, out)
      }
    } else {
      out.push({
        scope,
        groupId: scope === 'group' ? groupId : null,
        paneId: paneConfig.id,
        tabId
      })
    }
  }
}

/** @typedef {{ scope: 'workspace'|'group', groupId: string|null, paneId: string, tabId: string }} FlatTabSlot */

/**
 * @param {import('@turtle.tech/compositor').LayoutConfig|null|undefined} config
 * @param {Record<string, import('@turtle.tech/compositor').LayoutConfig>} groupLayouts
 * @returns {FlatTabSlot[]}
 */
export function buildFlattenedTabSlots(config, groupLayouts) {
  if (!config?.root) return []
  const slots = []
  const panes = orderedPanesFromRoot(config.root)
  for (let i = 0; i < panes.length; i++) {
    expandPaneTabs(panes[i].config, 'workspace', null, groupLayouts || {}, slots)
  }
  return slots
}

function activeTabId(ctx) {
  const tabs = ctx?.paneConfig?.tabs
  if (!Array.isArray(tabs) || tabs.length === 0) return null
  const idx = ctx.paneConfig.activeTabIndex
  return tabs[Math.max(0, Math.min(idx, tabs.length - 1))]
}

/**
 * @param {object} ctx focus context from resolveTabFocusContext
 * @param {FlatTabSlot[]} slots
 * @param {Record<string, import('@turtle.tech/compositor').LayoutConfig>} groupLayouts
 */
export function findFlattenedSlotIndex(ctx, slots, groupLayouts) {
  const tabId = activeTabId(ctx)
  if (!tabId || !slots.length) return -1
  const scope = ctx.scope === 'group' ? 'group' : 'workspace'
  const groupId = scope === 'group' ? ctx.groupId : null
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]
    if (s.scope === scope && (s.groupId || null) === (groupId || null) && s.paneId === ctx.paneId && s.tabId === tabId) {
      return i
    }
  }
  if (scope === 'workspace' && groupLayouts[tabId]) {
    for (let j = 0; j < slots.length; j++) {
      if (slots[j].scope === 'group' && slots[j].groupId === tabId) return j
    }
  }
  return -1
}

function getLayoutRoot(config, groupLayouts, slot) {
  if (slot.scope === 'group' && slot.groupId) {
    return { cfg: groupLayouts[slot.groupId], isGroup: true, groupId: slot.groupId }
  }
  return { cfg: config, isGroup: false, groupId: null }
}

function removeTabFromSlot(config, groupLayouts, slot, tabId) {
  const { cfg, isGroup } = getLayoutRoot(config, groupLayouts, slot)
  if (!cfg?.root) return false
  const pane = findPaneById(cfg.root, slot.paneId)
  if (!pane) return false
  const si = pane.tabs.indexOf(tabId)
  if (si === -1) return false
  pane.tabs.splice(si, 1)
  if (pane.activeTabIndex >= pane.tabs.length) {
    pane.activeTabIndex = Math.max(0, pane.tabs.length - 1)
  }
  if (pane.tabs.length > 1 && pane.grouped === false) delete pane.grouped
  ensureTabGroupIds(cfg.root)
  if (isGroup) groupLayouts[slot.groupId] = cfg
  return true
}

function insertTabAtSlot(config, groupLayouts, slot, tabId, insertAt) {
  const { cfg, isGroup } = getLayoutRoot(config, groupLayouts, slot)
  if (!cfg?.root) return false
  const pane = findPaneById(cfg.root, slot.paneId)
  if (!pane) return false
  const at = Math.max(0, Math.min(insertAt, pane.tabs.length))
  pane.tabs.splice(at, 0, tabId)
  pane.activeTabIndex = at
  if (pane.tabs.length > 1 && pane.grouped === false) delete pane.grouped
  ensureTabGroupIds(cfg.root)
  if (isGroup) groupLayouts[slot.groupId] = cfg
  return true
}

/**
 * @returns {{ config, groupLayouts: Record<string, *>, focus: FlatTabSlot }|null}
 */
export function moveTabInFlattenedOrder(config, groupLayouts, ctx, delta) {
  if (!config?.root || !ctx) return null
  const slots = buildFlattenedTabSlots(config, groupLayouts || {})
  const fromIdx = findFlattenedSlotIndex(ctx, slots, groupLayouts || {})
  if (fromIdx < 0) return null
  const toIdx = fromIdx + delta
  if (toIdx < 0 || toIdx >= slots.length) return null
  const from = slots[fromIdx]
  const to = slots[toIdx]
  const tabId = from.tabId
  if (from.scope === to.scope && from.groupId === to.groupId && from.paneId === to.paneId && from.tabId === to.tabId) {
    return null
  }

  const nextConfig = cloneConfig(config)
  const nextGroups = {}
  const srcGroups = groupLayouts || {}
  for (const k of Object.keys(srcGroups)) {
    nextGroups[k] = cloneConfig(srcGroups[k])
  }

  if (!removeTabFromSlot(nextConfig, nextGroups, from, tabId)) return null

  const { cfg: destLayout } = getLayoutRoot(nextConfig, nextGroups, to)
  const destPane = destLayout?.root ? findPaneById(destLayout.root, to.paneId) : null
  if (!destPane) return null
  let insertAt = destPane.tabs.indexOf(to.tabId)
  if (insertAt < 0) insertAt = destPane.tabs.length
  else if (fromIdx < toIdx) insertAt += 1

  if (!insertTabAtSlot(nextConfig, nextGroups, to, tabId, insertAt)) return null

  return {
    config: nextConfig,
    groupLayouts: nextGroups,
    focus: { scope: to.scope, groupId: to.groupId, paneId: to.paneId, tabId }
  }
}

/**
 * Next flattened slot, or null when `delta` walks off either end.
 * @returns {FlatTabSlot|null}
 */
export function nextFlattenedSlot(config, groupLayouts, ctx, delta) {
  const slots = buildFlattenedTabSlots(config, groupLayouts || {})
  const fromIdx = findFlattenedSlotIndex(ctx, slots, groupLayouts || {})
  if (fromIdx < 0) return null
  const toIdx = fromIdx + delta
  if (toIdx < 0 || toIdx >= slots.length) return null
  return slots[toIdx]
}

/** @returns {FlatTabSlot|null} */
export function flattenedEdgeSlot(config, groupLayouts, edge) {
  const slots = buildFlattenedTabSlots(config, groupLayouts || {})
  if (!slots.length) return null
  return edge === 'last' ? slots[slots.length - 1] : slots[0]
}

function cloneGroups(groupLayouts) {
  const next = {}
  const src = groupLayouts || {}
  for (const k of Object.keys(src)) next[k] = cloneConfig(src[k])
  return next
}

/**
 * Move `viewId` off `src` (including nested group innards) onto the first or
 * last pane of `dest`. Used when Alt+,/. walks past the workspace edge.
 * @returns {{ src: *, dest: *, groups: Record<string, *> }|null}
 */
export function transferViewToLayoutEdge(src, dest, groupLayouts, viewId, edge) {
  if (!viewId) return null
  const groups = cloneGroups(groupLayouts)
  const loc = locateView(viewId, src, groups)
  if (!loc) return null

  let nextSrc = src?.root ? cloneConfig(src) : { root: null }
  if (loc.groupId) {
    const gcfg = groups[loc.groupId]
    if (!gcfg?.root) return null
    const removed = removeViewFromLayout(gcfg, viewId)
    if (!removed.root) {
      delete groups[loc.groupId]
      nextSrc = nextSrc.root ? removeViewFromLayout(nextSrc, loc.groupId) : nextSrc
    } else {
      groups[loc.groupId] = removed
    }
  } else if (nextSrc.root) {
    nextSrc = removeViewFromLayout(nextSrc, viewId)
  } else {
    return null
  }

  let nextDest = dest?.root ? cloneConfig(dest) : { root: { tabs: [viewId], activeTabIndex: 0 } }
  if (dest?.root) {
    const panes = orderedPanesFromRoot(nextDest.root)
    if (!panes.length) nextDest = { root: { tabs: [viewId], activeTabIndex: 0 } }
    else {
      const pane = edge === 'last' ? panes[panes.length - 1] : panes[0]
      const insertAt = edge === 'last' ? pane.config.tabs.length : 0
      if (!insertTabsIntoConfig(nextDest, pane.id, 'tabbar', null, insertAt, [viewId], viewId)) return null
    }
  }
  if (nextSrc.root) ensureTabGroupIds(nextSrc.root)
  if (nextDest.root) ensureTabGroupIds(nextDest.root)
  return { src: nextSrc, dest: nextDest, groups }
}
