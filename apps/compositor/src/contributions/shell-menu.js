// Declarative context-menu contributions for shell chrome regions (navigator, inspector, status bar).

export function registerShellMenuContributions(registry) {
  registry.register({
    id: 'compositor.shell-navigator.panels',
    region: 'shell.navigator',
    group: 'panels',
    priority: 10,
    title: 'Navigator',
    items: (ctx) => [
      { id: 'ctx-nav-hide', label: 'Hide Navigator', icon: 'panel-left', onSelect: () => ctx.toggleSidebar?.('left') },
      { id: 'ctx-nav-inspector', label: 'Toggle Inspector', icon: 'panel-right', onSelect: () => ctx.toggleSidebar?.('right') }
    ]
  })

  registry.register({
    id: 'compositor.shell-navigator.system',
    region: 'shell.navigator',
    group: 'system',
    priority: 100,
    items: (ctx) => [
      { id: 'ctx-settings', label: 'Settings...', icon: 'settings', onSelect: () => ctx.openSettings?.() }
    ]
  })

  registry.register({
    id: 'compositor.shell-inspector.panels',
    region: 'shell.inspector',
    group: 'panels',
    priority: 10,
    title: 'Inspector',
    items: (ctx) => [
      { id: 'ctx-inspector-hide', label: 'Hide Inspector', icon: 'panel-right', onSelect: () => ctx.toggleSidebar?.('right') },
      { id: 'ctx-inspector-nav', label: 'Toggle Navigator', icon: 'panel-left', onSelect: () => ctx.toggleSidebar?.('left') }
    ]
  })

  registry.register({
    id: 'compositor.shell-inspector.system',
    region: 'shell.inspector',
    group: 'system',
    priority: 100,
    items: (ctx) => [
      { id: 'ctx-settings', label: 'Settings...', icon: 'settings', onSelect: () => ctx.openSettings?.() }
    ]
  })

  registry.register({
    id: 'compositor.shell-top.panels',
    region: 'shell.top',
    group: 'panels',
    priority: 10,
    title: 'Status bar',
    items: (ctx) => [
      {
        id: 'ctx-top-nav',
        label: ctx.leftOpen ? 'Hide Navigator' : 'Show Navigator',
        icon: 'panel-left',
        onSelect: () => ctx.toggleSidebar?.('left')
      },
      {
        id: 'ctx-top-inspector',
        label: ctx.rightOpen ? 'Hide Inspector' : 'Show Inspector',
        icon: 'panel-right',
        onSelect: () => ctx.toggleSidebar?.('right')
      }
    ]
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
}
