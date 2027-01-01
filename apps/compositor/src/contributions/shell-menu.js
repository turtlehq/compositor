// Declarative context-menu contributions for shell chrome regions (navigator, inspector, status bar).

export function registerShellMenuContributions(registry) {
  registry.register({
    id: 'compositor.shell-navigator.panels',
    region: 'shell.navigator',
    group: 'panels',
    priority: 10,
    title: 'Navigator',
    items: (ctx) => [
      { id: 'ctx-nav-hide', label: 'Hide Navigator', icon: 'panel-left', onSelect: () => ctx.toggleSidebar?.(ctx.primarySlot || 'left') },
      { id: 'ctx-nav-inspector', label: 'Toggle Inspector', icon: 'panel-right', onSelect: () => ctx.toggleSidebar?.(ctx.companionSlot || 'right') }
    ]
  })

  registry.register({
    id: 'compositor.shell-navigator.system',
    region: 'shell.navigator',
    group: 'system',
    priority: 100,
    items: (ctx) => [
      { id: 'ctx-settings', label: 'Settings...', icon: 'settings', onSelect: () => ctx.openSettings?.('shell') }
    ]
  })

  registry.register({
    id: 'compositor.shell-inspector.panels',
    region: 'shell.inspector',
    group: 'panels',
    priority: 10,
    title: 'Inspector',
    items: (ctx) => [
      { id: 'ctx-inspector-hide', label: 'Hide Inspector', icon: 'panel-right', onSelect: () => ctx.toggleSidebar?.(ctx.companionSlot || 'right') },
      { id: 'ctx-inspector-nav', label: 'Toggle Navigator', icon: 'panel-left', onSelect: () => ctx.toggleSidebar?.(ctx.primarySlot || 'left') }
    ]
  })

  registry.register({
    id: 'compositor.shell-inspector.system',
    region: 'shell.inspector',
    group: 'system',
    priority: 100,
    items: (ctx) => [
      { id: 'ctx-settings', label: 'Settings...', icon: 'settings', onSelect: () => ctx.openSettings?.('shell') }
    ]
  })

  registry.register({
    id: 'compositor.shell-top.panels',
    region: 'shell.top',
    group: 'panels',
    priority: 10,
    title: 'Status bar',
    items: (ctx) => {
      const pOpen = ctx.primaryOpen ?? ctx.leftOpen
      const cOpen = ctx.companionOpen ?? ctx.rightOpen
      return [
        {
          id: 'ctx-top-nav',
          label: pOpen ? 'Hide Navigator' : 'Show Navigator',
          icon: 'panel-left',
          onSelect: () => ctx.toggleSidebar?.(ctx.primarySlot || 'left')
        },
        {
          id: 'ctx-top-inspector',
          label: cOpen ? 'Hide Inspector' : 'Show Inspector',
          icon: 'panel-right',
          onSelect: () => ctx.toggleSidebar?.(ctx.companionSlot || 'right')
        }
      ]
    }
  })

  registry.register({
    id: 'compositor.shell-top.appearance',
    region: 'shell.top',
    group: 'appearance',
    priority: 50,
    items: (ctx) => [
      {
        id: 'ctx-top-look',
        label: `Look: ${ctx.isGlass ? 'Glass' : 'Solid'}`,
        icon: 'layers',
        onSelect: () => ctx.cycleMaterial?.()
      },
      {
        id: 'ctx-top-rim',
        label: `Rim: ${ctx.rim === 'lit' ? 'Lit' : 'Hairline'}`,
        icon: 'sliders',
        onSelect: () => ctx.cycleRim?.()
      },
      {
        id: 'ctx-top-collapse',
        label: 'Collapse inactive tabs',
        icon: ctx.collapseInactiveTabs ? 'check' : undefined,
        onSelect: () => ctx.toggleCollapseInactiveTabs?.()
      },
      {
        id: 'ctx-top-collapse-all',
        label: 'All tabs as icons',
        icon: ctx.collapseAllTabs ? 'check' : undefined,
        onSelect: () => ctx.toggleCollapseAllTabs?.()
      }
    ]
  })

  registry.register({
    id: 'compositor.shell-top.system',
    region: 'shell.top',
    group: 'system',
    priority: 100,
    items: (ctx) => [
      ctx.canReload
        ? { id: 'ctx-reload', label: 'Reload', icon: 'refresh-cw', hint: 'Alt+R', onSelect: () => ctx.reloadHost?.() }
        : null,
      { id: 'ctx-settings', label: 'Settings...', icon: 'settings', onSelect: () => ctx.openSettings?.() }
    ]
  })

  registry.register({
    id: 'compositor.rail-lens.order',
    region: 'rail.lens',
    group: 'order',
    priority: 10,
    title: (ctx) => ctx.lens?.label || 'Lens',
    items: (ctx) => [
      {
        id: 'ctx-rail-move-prev',
        label: ctx.isHorizontal ? 'Move Left' : 'Move Up',
        icon: ctx.isHorizontal ? 'chevron-left' : 'chevron-up',
        disabled: !ctx.canMovePrev,
        onSelect: () => ctx.movePrev?.()
      },
      {
        id: 'ctx-rail-move-next',
        label: ctx.isHorizontal ? 'Move Right' : 'Move Down',
        icon: ctx.isHorizontal ? 'chevron-right' : 'chevron-down',
        disabled: !ctx.canMoveNext,
        onSelect: () => ctx.moveNext?.()
      }
    ]
  })

  registry.register({
    id: 'compositor.rail-lens.manage',
    region: 'rail.lens',
    group: 'manage',
    priority: 30,
    items: (ctx) => [
      {
        id: 'ctx-rail-remove',
        label: 'Remove Lens',
        icon: 'trash',
        danger: true,
        disabled: !ctx.canRemove,
        onSelect: () => ctx.removeLens?.()
      }
    ]
  })

  registry.register({
    id: 'compositor.rail-bar.manage',
    region: 'rail.bar',
    group: 'manage',
    priority: 70,
    items: (ctx) => [
      ctx.canRestore
        ? {
            id: 'ctx-rail-restore',
            label: 'Restore Default Lenses',
            icon: 'refresh-cw',
            onSelect: () => ctx.restoreLenses?.()
          }
        : null
    ]
  })
}
