// Context menu resolution & stage/shell context handlers extracted from App.svelte.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().

import {
  cloneConfig,
  ensureTabGroupIds,
  findFirstTabGroup,
  isMaximizedForView,
  isPaneGrouped,
  removeViewFromLayout,
  toggleMaximizedView
} from '@turtle.tech/compositor'
import { findPaneById } from '../layout/layout-ops.js'
import { menuRegistry } from '../contributions/index.js'

export function createContextMenuController(deps) {
  function contextCloseOtherTabs(groupId, tabId, pane) {
    if (!pane) return
    const others = pane.tabs.filter((t) => t !== tabId)
    if (others.length === 0) return
    if (!groupId) {
      deps.getStageApi()?.captureBefore('pointer')
      const current = deps.getConfig()
      let next = current
      for (let i = 0; i < others.length; i++) {
        const res = removeViewFromLayout(next, others[i])
        if (!res.root) {
          deps.setConfig({ root: null })
          deps.dropGroupLayouts(others)
          return
        }
        next = res
      }
      ensureTabGroupIds(next.root, current.root)
      deps.setConfig(next)
      deps.dropGroupLayouts(others)
      return
    }
    const gcfg = deps.getGroupLayouts()[groupId]
    if (!gcfg?.root) return
    let next = cloneConfig(gcfg)
    for (let i = 0; i < others.length; i++) {
      const res = removeViewFromLayout(next, others[i])
      if (!res.root) {
        deps.handleGroupClose(groupId)
        return
      }
      next = res
    }
    ensureTabGroupIds(next.root, gcfg.root)
    deps.handleGroupConfigChange(groupId, next)
  }

  function reloadHost() {
    deps.getStageApi()?.reloadHost?.()
  }

  function openContributedMenu(region, pt, ctx) {
    const build = () =>
      menuRegistry.resolve(region, {
        getSetting: deps.getContextSetting,
        setSetting: deps.setContextSetting,
        openSettings: deps.openSettings,
        ...ctx
      })
    const resolved = build()
    if (!resolved.items.length) return
    const refresh = () => {
      const cur = deps.getContextMenu()
      if (!cur) return
      const next = build()
      deps.setContextMenu({ ...cur, title: next.title || '', items: next.items.filter(Boolean) })
    }
    deps.openContextMenuAt(pt.x, pt.y, resolved.title, resolved.items, refresh)
  }

  function contextWorkspaceMenu(ev) {
    openContributedMenu('workspace', deps.contextPoint(ev), {
      activeDesk: deps.getActiveDesk(),
      hasPanes: deps.getHasPanes(),
      deskIcons: deps.getDeskIcons(),
      canReload: Boolean(deps.getStageApi()?.canReloadHost?.()),
      wsLabel: deps.wsLabel,
      reset: deps.reset,
      beginRenameDesk: deps.beginRenameDesk,
      reloadHost
    })
  }

  function contextWorkspaceTabMenu(ev, di) {
    openContributedMenu('workspace.tab', deps.contextPoint(ev), {
      activeDesk: deps.getActiveDesk(),
      deskIndex: di,
      deskIcons: deps.getDeskIcons(),
      canReload: Boolean(deps.getStageApi()?.canReloadHost?.()),
      wsLabel: deps.wsLabel,
      switchDesk: deps.switchDesk,
      beginRenameDesk: deps.beginRenameDesk,
      reset: deps.reset,
      reloadHost
    })
  }

  function contextRegionMenu(ev, region) {
    const pt = deps.contextPoint(ev)
    const slotCtx = {
      primarySlot: deps.getPrimarySlot(),
      companionSlot: deps.getCompanionSlot(),
      primaryOpen: deps.getPrimaryOpen(),
      companionOpen: deps.getCompanionOpen(),
      toggleSidebar: deps.toggleSidebar
    }
    if (region === 'navigator') {
      openContributedMenu('shell.navigator', pt, slotCtx)
      return
    }
    if (region === 'inspector') {
      openContributedMenu('shell.inspector', pt, slotCtx)
      return
    }
    if (region === 'top') {
      openContributedMenu('shell.top', pt, {
        ...slotCtx,
        leftOpen: deps.getLeftOpen(),
        rightOpen: deps.getRightOpen(),
        isGlass: deps.getIsGlass(),
        rim: deps.getRim(),
        collapseInactiveTabs: deps.getCollapseInactiveTabs(),
        collapseAllTabs: deps.getCollapseAllTabs(),
        canReload: Boolean(deps.getStageApi()?.canReloadHost?.()),
        cycleMaterial: deps.cycleMaterial,
        cycleRim: deps.cycleRim,
        toggleCollapseInactiveTabs: deps.toggleCollapseInactiveTabs,
        toggleCollapseAllTabs: deps.toggleCollapseAllTabs,
        reloadHost
      })
      return
    }
    openContributedMenu('shell.bottom', pt, {
      activeDesk: deps.getActiveDesk(),
      hasPanes: deps.getHasPanes(),
      deskIcons: deps.getDeskIcons(),
      canReload: Boolean(deps.getStageApi()?.canReloadHost?.()),
      beginRenameDesk: deps.beginRenameDesk,
      reset: deps.reset,
      reloadHost
    })
  }

  function contextNavViewMenu(ev, viewId) {
    const loc = deps.locateView(viewId)
    const viewTitles = deps.getViewTitles()
    openContributedMenu('nav.view', deps.contextPoint(ev), {
      viewId,
      viewTitle: viewTitles[viewId] ?? viewId,
      loc,
      openView: () => deps.activateViewFromNav(viewId),
      pinView: () => deps.pinNavView(viewId),
      closeView: () => {
        if (loc.groupId) deps.contextCloseTab(loc.groupId, viewId)
        else deps.handleCloseTab(viewId)
      }
    })
  }

  function contextGroupNavMenu(ev, node) {
    openContributedMenu('nav.group', deps.contextPoint(ev), {
      node,
      toggleNav: () => deps.toggleNav(node.id),
      showInStage: () => deps.activateViewFromNav(node.viewId)
    })
  }

  function contextPinnedNavMenu(ev, viewId) {
    const pinConfig = deps.getPinConfig()
    const grp = pinConfig?.root ? findFirstTabGroup(pinConfig.root) : null
    const viewTitles = deps.getViewTitles()
    openContributedMenu('nav.pinned', deps.contextPoint(ev), {
      viewId,
      viewTitle: viewTitles[viewId] ?? viewId,
      hasPinGroup: Boolean(grp),
      openPinned: () => deps.selectPinnedView(viewId),
      unpinView: () => deps.unpinNavView(viewId),
      closePinned: () => deps.handlePinCloseTab(viewId)
    })
  }

  function togglePaneFullscreenInMenu(info, viewId) {
    if (!viewId) return
    if (info.groupId) {
      const gcfg = deps.getGroupLayouts()[info.groupId]
      if (!gcfg?.root) return
      deps.handleGroupConfigChange(info.groupId, toggleMaximizedView(gcfg, viewId, 'pane'))
      return
    }
    if (info.scope === 'pin') {
      const pinConfig = deps.getPinConfig()
      if (!pinConfig?.root) return
      deps.getPinStageApi()?.captureBefore?.('pointer')
      deps.setPinConfig(toggleMaximizedView(pinConfig, viewId, 'pane'))
      return
    }
    const config = deps.getConfig()
    if (!config?.root) return
    deps.getStageApi()?.captureBefore?.('pointer')
    deps.setConfig(toggleMaximizedView(config, viewId, 'pane'))
  }

  function paneFullscreenMenuItem(info, cfg, viewId) {
    if (!viewId) return null
    const active = Boolean(cfg && isMaximizedForView(cfg, viewId, 'pane'))
    return {
      id: 'ctx-pane-fullscreen',
      label: active ? 'Exit pane fullscreen' : 'Pane fullscreen',
      icon: active ? 'minimize' : 'maximize',
      onSelect: () => togglePaneFullscreenInMenu(info, viewId)
    }
  }

  function handleStageContextMenu(info) {
    if (!info) return
    if (info.region === 'workspace') {
      contextWorkspaceMenu(info)
      return
    }
    const pt = { x: info.x, y: info.y }
    const viewTitles = deps.getViewTitles()
    const groupLayouts = deps.getGroupLayouts()
    if (info.scope === 'pin') {
      const pinConfig = deps.getPinConfig()
      const pinMenuCfg = info.groupId ? groupLayouts[info.groupId] : pinConfig
      const pinMenuPane = pinMenuCfg?.root ? findPaneById(pinMenuCfg.root, info.paneId) : null
      const pane = pinConfig?.root ? findPaneById(pinConfig.root, info.paneId) : null
      const activeTabId = pinMenuPane ? pinMenuPane.tabs[pinMenuPane.activeTabIndex] : null
      if (info.region === 'tab' && info.tabId) {
        openContributedMenu('pin.tab', pt, {
          tabId: info.tabId,
          viewTitle: viewTitles[info.tabId] ?? info.tabId,
          pane,
          fullscreenItem: paneFullscreenMenuItem(info, pinMenuCfg, info.tabId),
          unpin: () => deps.handleUnpinActiveTab(info.paneId, info.tabId),
          closeTab: () => deps.handlePinCloseTab(info.tabId),
          newTab: () => deps.handlePinAddTab(pane)
        })
        return
      }
      if (!pane) return
      openContributedMenu('pin.bar', pt, {
        activeTabId,
        fullscreenItem: paneFullscreenMenuItem(info, pinMenuCfg, activeTabId),
        newTab: () => deps.handlePinAddTab(pane),
        unpinActive: () => deps.handleUnpinActiveTab(info.paneId, activeTabId),
        closePane: () => deps.handlePinClosePane([...pane.tabs])
      })
      return
    }

    const cfg = info.groupId ? groupLayouts[info.groupId] : deps.getConfig()
    const pane = cfg?.root ? findPaneById(cfg.root, info.paneId) : null
    if (!pane) {
      contextWorkspaceMenu(info)
      return
    }
    const activeTabId = pane.tabs[pane.activeTabIndex]
    const paneGrouped = isPaneGrouped(pane)
    const groupActionLabel = paneGrouped
      ? pane.tabs.length > 1
        ? 'Ungroup Tabs'
        : 'Ungroup Pane'
      : 'Group Pane'
    const runGroupAction = () => {
      if (paneGrouped) deps.handleUngroupTabs(info.paneId, info.groupId ?? null)
      else deps.handleGroupPane(info.paneId, info.groupId ?? null)
    }
    if (info.region === 'tab' && info.tabId) {
      openContributedMenu('pane.tab', pt, {
        tabId: info.tabId,
        viewTitle: viewTitles[info.tabId] ?? info.tabId,
        pane,
        groupActionLabel,
        fullscreenItem: paneFullscreenMenuItem(info, cfg, info.tabId),
        pinTab: () => {
          if (info.groupId) deps.handleGroupPinView(info.groupId, info.paneId, info.tabId)
          else deps.handlePinActiveTab(info.paneId, info.tabId)
        },
        closeTab: () => deps.contextCloseTab(info.groupId, info.tabId),
        closeOtherTabs: () => contextCloseOtherTabs(info.groupId, info.tabId, pane),
        newTab: () => deps.contextAddTab(info.groupId, pane),
        newGroup: () => deps.handleNewGroupTab(info.paneId, info.groupId, null),
        toggleGroup: runGroupAction
      })
      return
    }

    openContributedMenu('pane.bar', pt, {
      activeTabId,
      groupActionLabel,
      fullscreenItem: paneFullscreenMenuItem(info, cfg, activeTabId),
      newTab: () => deps.contextAddTab(info.groupId, pane),
      toggleGroup: runGroupAction,
      newGroup: () => deps.handleNewGroupTab(info.paneId, info.groupId, null),
      pinActive: () => {
        if (info.groupId) deps.handleGroupPinView(info.groupId, info.paneId, activeTabId)
        else deps.handlePinActiveTab(info.paneId, activeTabId)
      },
      splitRight: () => {
        if (info.groupId) deps.handleGroupSplitView(info.groupId, activeTabId, 'right')
        else deps.handleSplitPane(activeTabId, 'right')
      },
      splitDown: () => {
        if (info.groupId) deps.handleGroupSplitView(info.groupId, activeTabId, 'down')
        else deps.handleSplitPane(activeTabId, 'down')
      },
      closePane: () => deps.contextClosePane(info.groupId, [...pane.tabs])
    })
  }

  return {
    openContributedMenu,
    contextWorkspaceMenu,
    contextWorkspaceTabMenu,
    contextRegionMenu,
    contextNavViewMenu,
    contextGroupNavMenu,
    contextPinnedNavMenu,
    handleStageContextMenu
  }
}
