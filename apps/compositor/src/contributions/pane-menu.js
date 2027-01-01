// Declarative context-menu and overflow-menu contributions for stage panes, tabs, and pinned overlays.

export function registerPaneMenuContributions(registry) {
  registry.register({
    id: 'compositor.pin-tab.actions',
    region: 'pin.tab',
    group: 'tab',
    priority: 10,
    title: (ctx) => ctx.viewTitle || ctx.tabId || '',
    items: (ctx) => [
      { id: 'ctx-pin-unpin', label: 'Unpin to Workspace', icon: 'pin-off', onSelect: () => ctx.unpin?.() },
      ctx.fullscreenItem || null,
      { id: 'ctx-pin-close-tab', label: 'Close Tab', icon: 'x', danger: true, onSelect: () => ctx.closeTab?.() }
    ]
  })

  registry.register({
    id: 'compositor.pin-tab.create',
    region: 'pin.tab',
    group: 'create',
    priority: 50,
    items: (ctx) => [
      { id: 'ctx-pin-new-tab', label: 'New Tab', icon: 'plus', disabled: !ctx.pane, onSelect: () => ctx.newTab?.() }
    ]
  })

  registry.register({
    id: 'compositor.pin-bar.tabs',
    region: 'pin.bar',
    group: 'tabs',
    priority: 10,
    title: 'Tab settings',
    items: (ctx) => [
      { id: 'ctx-pin-new-tab', label: 'New Tab', icon: 'plus', onSelect: () => ctx.newTab?.() },
      {
        id: 'ctx-pin-collapse',
        label: 'Collapse inactive tabs',
        icon: ctx.collapseInactiveTabs ? 'check' : undefined,
        onSelect: () => ctx.toggleCollapseInactiveTabs?.()
      },
      {
        id: 'ctx-pin-collapse-all',
        label: 'All tabs as icons',
        icon: ctx.collapseAllTabs ? 'check' : undefined,
        onSelect: () => ctx.toggleCollapseAllTabs?.()
      }
    ]
  })

  registry.register({
    id: 'compositor.pin-bar.pane',
    region: 'pin.bar',
    group: 'pane',
    priority: 50,
    items: (ctx) => [
      {
        id: 'ctx-pin-pin-active',
        label: 'Unpin Active Tab',
        icon: 'pin-off',
        disabled: !ctx.activeTabId,
        onSelect: () => ctx.unpinActive?.()
      },
      ctx.fullscreenItem || null,
      { id: 'ctx-pin-close-pane', label: 'Close Pane', icon: 'x', danger: true, onSelect: () => ctx.closePane?.() }
    ]
  })

  registry.register({
    id: 'compositor.pane-tab.actions',
    region: 'pane.tab',
    group: 'tab',
    priority: 10,
    title: (ctx) => ctx.viewTitle || ctx.tabId || '',
    items: (ctx) => [
      { id: 'ctx-pin-tab', label: 'Pin Tab', icon: 'pin', onSelect: () => ctx.pinTab?.() },
      ctx.fullscreenItem || null,
      { id: 'ctx-close-tab', label: 'Close Tab', icon: 'x', danger: true, onSelect: () => ctx.closeTab?.() },
      {
        id: 'ctx-close-other-tabs',
        label: 'Close Other Tabs',
        icon: 'trash',
        disabled: !ctx.pane || ctx.pane.tabs.length < 2,
        onSelect: () => ctx.closeOtherTabs?.()
      }
    ]
  })

  registry.register({
    id: 'compositor.pane-tab.group',
    region: 'pane.tab',
    group: 'group',
    priority: 50,
    items: (ctx) => [
      { id: 'ctx-new-tab', label: 'New Tab', icon: 'plus', onSelect: () => ctx.newTab?.() },
      { id: 'ctx-new-group', label: 'New Group Tab', icon: 'layers', onSelect: () => ctx.newGroup?.() },
      { id: 'ctx-toggle-group', label: ctx.groupActionLabel || 'Group Pane', icon: 'layers', onSelect: () => ctx.toggleGroup?.() }
    ]
  })

  registry.register({
    id: 'compositor.pane-bar.tabs',
    region: 'pane.bar',
    group: 'tabs',
    priority: 10,
    title: 'Tab settings',
    items: (ctx) => [
      { id: 'ctx-new-tab', label: 'New Tab', icon: 'plus', onSelect: () => ctx.newTab?.() },
      { id: 'ctx-toggle-group-bar', label: ctx.groupActionLabel || 'Group Pane', icon: 'layers', onSelect: () => ctx.toggleGroup?.() },
      { id: 'ctx-new-group', label: 'New Group Tab', icon: 'layers', onSelect: () => ctx.newGroup?.() },
      {
        id: 'ctx-pin-active',
        label: 'Pin Active Tab',
        icon: 'pin',
        disabled: !ctx.activeTabId,
        onSelect: () => ctx.pinActive?.()
      }
    ]
  })

  registry.register({
    id: 'compositor.pane-bar.split',
    region: 'pane.bar',
    group: 'split',
    priority: 50,
    items: (ctx) => [
      {
        id: 'ctx-split-right',
        label: 'Split Right',
        icon: 'panel-right',
        disabled: !ctx.activeTabId,
        onSelect: () => ctx.splitRight?.()
      },
      {
        id: 'ctx-split-down',
        label: 'Split Down',
        icon: 'panel-left',
        disabled: !ctx.activeTabId,
        onSelect: () => ctx.splitDown?.()
      },
      ctx.fullscreenItem || null
    ]
  })

  registry.register({
    id: 'compositor.pane-bar.options',
    region: 'pane.bar',
    group: 'options',
    priority: 100,
    items: (ctx) => [
      {
        id: 'ctx-collapse-tabs',
        label: 'Collapse inactive tabs',
        icon: ctx.collapseInactiveTabs ? 'check' : undefined,
        onSelect: () => ctx.toggleCollapseInactiveTabs?.()
      },
      {
        id: 'ctx-collapse-all-tabs',
        label: 'All tabs as icons',
        icon: ctx.collapseAllTabs ? 'check' : undefined,
        onSelect: () => ctx.toggleCollapseAllTabs?.()
      },
      { id: 'ctx-close-pane', label: 'Close Pane', icon: 'x', danger: true, onSelect: () => ctx.closePane?.() }
    ]
  })

  // Stage.svelte pane overflow menu
  registry.register({
    id: 'compositor.pane-menu.layout',
    region: 'pane.menu',
    group: 'layout',
    priority: 10,
    items: (ctx) => {
      const list = [
        {
          objectName: 'pane-menu-split-right',
          label: 'Split H',
          hint: ctx.canH ? 'right' : 'min',
          hintDanger: !ctx.canH,
          onSelect: () => ctx.splitRight?.()
        },
        {
          objectName: 'pane-menu-split-down',
          label: 'Split V',
          hint: ctx.canV ? 'down' : 'min',
          hintDanger: !ctx.canV,
          onSelect: () => ctx.splitDown?.()
        }
      ]
      if (ctx.hasUngroupTabs && ctx.tabCount > 1) {
        list.push({
          objectName: 'pane-menu-ungroup',
          label: 'Ungroup Tabs',
          muted: !ctx.canUngroup,
          hint: ctx.canUngroup ? `${ctx.tabCount} tabs` : 'min',
          hintDanger: !ctx.canUngroup,
          onSelect: () => ctx.ungroup?.()
        })
      }
      if (ctx.hasUngroupTabs && ctx.tabCount === 1) {
        list.push({
          objectName: 'pane-menu-toggle-group',
          label: ctx.isGrouped ? 'Ungroup Pane' : 'Group Pane',
          hint: '⌘G',
          onSelect: () => ctx.ungroup?.()
        })
      }
      list.push({
        objectName: 'pane-menu-fullscreen',
        label: ctx.paneFullscreen ? 'Exit pane fullscreen' : 'Pane fullscreen',
        hint: ctx.paneFullscreen ? 'Esc' : '⌥⇧F',
        onSelect: () => ctx.toggleFullscreen?.()
      })
      return list
    }
  })

  registry.register({
    id: 'compositor.pane-menu.actions',
    region: 'pane.menu',
    group: 'actions',
    priority: 50,
    items: (ctx) => {
      const list = []
      if (ctx.hasPane) {
        list.push(
          { objectName: 'pane-menu-move-left', label: 'Move Group Left', hint: 'alt+shift+←', onSelect: () => ctx.moveLeft?.() },
          { objectName: 'pane-menu-move-right', label: 'Move Group Right', hint: 'alt+shift+→', onSelect: () => ctx.moveRight?.() },
          { objectName: 'pane-menu-new-tab', label: 'New Tab', hint: '+', onSelect: () => ctx.newTab?.() }
        )
        if (!ctx.isPinOverlay && ctx.hasPinActiveTab) {
          list.push({ objectName: 'pane-menu-pin', label: 'Pin Active Tab', hint: '⌥⇧P', onSelect: () => ctx.pin?.() })
        }
        if (ctx.isPinOverlay && ctx.hasUnpinActive) {
          list.push({ objectName: 'pane-menu-unpin', label: 'Unpin Active Tab', onSelect: () => ctx.unpin?.() })
        }
      }
      if (ctx.hasNewGroupTab) {
        list.push({ objectName: 'pane-menu-new-group', label: 'New Group Tab', hint: 'nested', onSelect: () => ctx.newGroup?.() })
      }
      return list
    }
  })

  registry.register({
    id: 'compositor.pane-menu.danger',
    region: 'pane.menu',
    group: 'danger',
    priority: 100,
    items: (ctx) => [
      { objectName: 'pane-menu-close', label: 'Close Pane', danger: true, onSelect: () => ctx.closePane?.() }
    ]
  })

  // GroupContent.svelte nested pane overflow menu
  registry.register({
    id: 'compositor.group-menu.layout',
    region: 'pane.menu.group',
    group: 'layout',
    priority: 10,
    items: (ctx) => {
      const list = [
        {
          objectName: 'group-menu-split-right',
          label: 'Split H',
          hint: ctx.canH ? 'right' : 'min',
          hintDanger: !ctx.canH,
          onSelect: () => ctx.splitRight?.()
        },
        {
          objectName: 'group-menu-split-down',
          label: 'Split V',
          hint: ctx.canV ? 'down' : 'min',
          hintDanger: !ctx.canV,
          onSelect: () => ctx.splitDown?.()
        }
      ]
      if (ctx.hasPane) {
        list.push(
          { objectName: 'group-menu-new-tab', label: 'New Tab', hint: '+', onSelect: () => ctx.newTab?.() },
          { objectName: 'group-menu-pin', label: 'Pin Active Tab', onSelect: () => ctx.pin?.() }
        )
      }
      list.push({
        objectName: 'group-menu-fullscreen',
        label: ctx.paneFullscreen ? 'Exit pane fullscreen' : 'Pane fullscreen',
        hint: ctx.paneFullscreen ? 'Esc' : '⌥⇧F',
        onSelect: () => ctx.toggleFullscreen?.()
      })
      return list
    }
  })

  registry.register({
    id: 'compositor.group-menu.danger',
    region: 'pane.menu.group',
    group: 'danger',
    priority: 100,
    items: (ctx) => [
      ctx.hasNewGroupTab && ctx.hasPane
        ? { objectName: 'group-menu-new-group', label: 'New Group Tab', hint: 'nested', onSelect: () => ctx.newGroup?.() }
        : null,
      { objectName: 'group-menu-close', label: 'Close Pane', danger: true, onSelect: () => ctx.closePane?.() }
    ]
  })
}
