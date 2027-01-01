// Declarative context-menu contributions for navigator tree rows (views, groups, pinned).

export function registerNavigatorMenuContributions(registry) {
  registry.register({
    id: 'compositor.nav-view.actions',
    region: 'nav.view',
    group: 'view',
    priority: 10,
    title: (ctx) => ctx.viewTitle || ctx.viewId || '',
    items: (ctx) => [
      { id: 'ctx-nav-open', label: 'Open View', icon: 'panel-right', onSelect: () => ctx.openView?.() },
      ctx.loc ? { id: 'ctx-nav-pin', label: 'Pin Tab', icon: 'pin', onSelect: () => ctx.pinView?.() } : null,
      ctx.loc
        ? { id: 'ctx-nav-close', label: 'Close Tab', icon: 'x', danger: true, onSelect: () => ctx.closeView?.() }
        : null
    ]
  })

  registry.register({
    id: 'compositor.nav-group.actions',
    region: 'nav.group',
    group: 'group',
    priority: 10,
    title: (ctx) => ctx.node?.label || '',
    items: (ctx) => [
      {
        id: 'ctx-nav-group-toggle',
        label: ctx.node?.collapsed ? 'Expand Group' : 'Collapse Group',
        icon: ctx.node?.collapsed ? 'chevron-right' : 'chevron-down',
        onSelect: () => ctx.toggleNav?.()
      },
      { id: 'ctx-nav-group-open', label: 'Show in Stage', icon: 'layers', onSelect: () => ctx.showInStage?.() }
    ]
  })

  registry.register({
    id: 'compositor.nav-pinned.actions',
    region: 'nav.pinned',
    group: 'pinned',
    priority: 10,
    title: (ctx) => ctx.viewTitle || ctx.viewId || '',
    items: (ctx) => [
      { id: 'ctx-pinned-open', label: 'Open Pinned Dialog', icon: 'pin', onSelect: () => ctx.openPinned?.() },
      ctx.hasPinGroup
        ? { id: 'ctx-pinned-unpin', label: 'Unpin to Workspace', icon: 'pin-off', onSelect: () => ctx.unpinView?.() }
        : null,
      { id: 'ctx-pinned-close', label: 'Close Tab', icon: 'x', danger: true, onSelect: () => ctx.closePinned?.() }
    ]
  })
}
