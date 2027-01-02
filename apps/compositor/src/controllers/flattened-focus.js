// Focus a flattened tab slot, including the chain of nested group hosts.
// Stage passes live getters because groupLayouts and view ownership are derived.
export function activateFlattenedSlot(slot, deps) {
  if (!slot?.tabId) return
  const nested = deps.nestedLeafViews().get(slot.tabId)
  if (nested) {
    const hostId = deps.nestedGroupHosts().get(slot.groupId)
    const host = hostId ? deps.viewOwnership().ownerMap.get(hostId) : null
    if (host && !host.isActive) deps.activateTab(host.pane.config, host.tabIndex, 'keyboard')
    deps.focusNestedLeaf(nested)
    const groupLayouts = deps.groupLayouts()
    for (let i = 0; i < nested.focusChain.length; i++) {
      const { groupId, paneId } = nested.focusChain[i]
      const gcfg = groupLayouts[groupId]
      if (!gcfg?.root) continue
      const nextG = deps.cloneConfig(gcfg)
      const pane = deps.findPaneById(nextG.root, paneId)
      const hostTab = i + 1 < nested.focusChain.length ? nested.focusChain[i + 1].groupId : slot.tabId
      const idx = pane ? pane.tabs.indexOf(hostTab) : -1
      if (idx >= 0 && pane.activeTabIndex !== idx) {
        pane.activeTabIndex = idx
        deps.onGroupConfigChange?.(groupId, nextG)
      }
    }
    deps.onFocusView?.(slot.tabId)
    return
  }
  const owner = deps.viewOwnership().ownerMap.get(slot.tabId)
  if (!owner) return
  deps.setFocusedPaneId(owner.pane.id)
  deps.activateTab(owner.pane.config, owner.tabIndex, 'keyboard')
  deps.onFocusView?.(slot.tabId)
}
