// Pure cross-boundary tab drag/drop calculation between outer stage and nested groups.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().

import {
  cloneConfig,
  ensureTabGroupIds,
  findTabGroupForViewId,
  removeViewFromLayout
} from '@turtle.tech/compositor'
import {
  collectGroupSubtreeIds as collectGroupSubtreeIdsBase,
  findPaneById,
  insertTabsIntoConfig
} from '../layout/layout-ops.js'

export function computeCrossBoundaryDrop(p, { config, groupLayouts }) {
  if (!p || !p.tabIds || p.tabIds.length === 0) return null
  const tabIds = [...p.tabIds]
  const activeTabId = p.activeTabId
  const activeIdx = Math.max(0, tabIds.indexOf(activeTabId))
  const sourceIsGroup = p.sourceKind === 'group'
  const targetIsGroup = p.targetKind === 'group'
  const sourceGroupId = p.sourceGroupId
  const targetGroupId = p.targetGroupId
  if (!sourceIsGroup && targetIsGroup) {
    for (let i = 0; i < tabIds.length; i++) if (groupLayouts[tabIds[i]]) return null
  }

  // Same nested pane tabbar reorder.
  if (
    sourceIsGroup &&
    targetIsGroup &&
    sourceGroupId === targetGroupId &&
    p.sourcePaneId === p.targetPaneId &&
    p.hoverKind === 'tabbar'
  ) {
    const gcfg = groupLayouts[sourceGroupId]
    if (!gcfg?.root) return null
    const next = cloneConfig(gcfg)
    const dest = findPaneById(next.root, p.targetPaneId)
    if (!dest) return null
    const rawInsert = p.tabIndex !== undefined && p.tabIndex !== null ? p.tabIndex : dest.tabs.length
    let removedBefore = 0
    for (let i = 0; i < tabIds.length; i++) {
      const idx = dest.tabs.indexOf(tabIds[i])
      if (idx !== -1 && idx < rawInsert) removedBefore++
    }
    for (let i = dest.tabs.length - 1; i >= 0; i--) {
      if (tabIds.indexOf(dest.tabs[i]) !== -1) dest.tabs.splice(i, 1)
    }
    const insertAt = Math.max(0, Math.min(rawInsert - removedBefore, dest.tabs.length))
    dest.tabs.splice(insertAt, 0, ...tabIds)
    dest.activeTabIndex = insertAt + activeIdx
    ensureTabGroupIds(next.root, gcfg.root)
    return {
      outerTouched: false,
      nextOuter: null,
      nextGroups: { ...groupLayouts, [sourceGroupId]: next }
    }
  }

  let nextGroups = { ...groupLayouts }
  let nextOuter = null
  let outerTouched = false
  const getOuter = () => {
    if (!nextOuter) nextOuter = cloneConfig(config)
    return nextOuter
  }

  // Remove from source.
  if (!sourceIsGroup) {
    const outer = getOuter()
    for (let i = 0; i < tabIds.length; i++) {
      if (!outer.root) return null
      const res = removeViewFromLayout(outer, tabIds[i])
      if (!res.root) return null
      nextOuter = res
    }
    outerTouched = true
  } else {
    const gcfg = nextGroups[sourceGroupId]
    if (!gcfg?.root) return null
    let nextG = cloneConfig(gcfg)
    let emptied = false
    for (let i = 0; i < tabIds.length; i++) {
      const res = removeViewFromLayout(nextG, tabIds[i])
      if (!res.root) {
        emptied = true
        break
      }
      nextG = res
    }
    if (emptied) {
      delete nextGroups[sourceGroupId]
    } else {
      ensureTabGroupIds(nextG.root, gcfg.root)
      nextGroups[sourceGroupId] = nextG
    }
  }

  // Insert into target.
  if (!targetIsGroup) {
    const outer = getOuter()
    if (!outer.root) return null
    if (!insertTabsIntoConfig(outer, p.targetPaneId, p.hoverKind, p.side, p.tabIndex, tabIds, activeTabId)) return null
    outerTouched = true
  } else {
    const baseG = nextGroups[targetGroupId]
    if (!baseG?.root) return null
    const nextT = cloneConfig(baseG)
    if (!insertTabsIntoConfig(nextT, p.targetPaneId, p.hoverKind, p.side, p.tabIndex, tabIds, activeTabId)) return null
    ensureTabGroupIds(nextT.root, baseG.root)
    nextGroups[targetGroupId] = nextT
  }

  // Empty nested group closes its owning Group tab (outer or nested parent).
  if (sourceIsGroup && !nextGroups[sourceGroupId]) {
    const victims = [...collectGroupSubtreeIdsBase(sourceGroupId, nextGroups)]
    for (let i = 0; i < victims.length; i++) delete nextGroups[victims[i]]
    let removed = false
    const outer = getOuter()
    if (outer.root && findTabGroupForViewId(outer.root, sourceGroupId)) {
      const res = removeViewFromLayout(outer, sourceGroupId)
      if (res.root) {
        ensureTabGroupIds(res.root, outer.root)
        nextOuter = res
      } else {
        return null
      }
      removed = true
      outerTouched = true
    }
    if (!removed) {
      for (const gid of Object.keys(nextGroups)) {
        const gcfg = nextGroups[gid]
        if (!gcfg?.root || gid === sourceGroupId) continue
        if (!findTabGroupForViewId(gcfg.root, sourceGroupId)) continue
        const res = removeViewFromLayout(gcfg, sourceGroupId)
        if (!res.root) {
          delete nextGroups[gid]
        } else {
          ensureTabGroupIds(res.root, gcfg.root)
          nextGroups[gid] = res
        }
        removed = true
        break
      }
    }
    if (!removed) return null
  }

  return { outerTouched, nextOuter, nextGroups }
}
