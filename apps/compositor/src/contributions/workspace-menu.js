// Declarative context-menu contributions for workspace and bottom bar regions.

export function registerWorkspaceMenuContributions(registry) {
  registry.register({
    id: 'compositor.workspace.actions',
    region: 'workspace',
    group: 'workspace',
    priority: 10,
    title: (ctx) => ctx.wsLabel?.(ctx.activeDesk) || '',
    items: (ctx) => [
      {
        id: 'ctx-ws-reset',
        label: ctx.hasPanes ? 'Reset Workspace' : 'Open Default Layout',
        icon: 'maximize',
        onSelect: () => ctx.reset?.()
      },
      {
        id: 'ctx-ws-rename',
        label: 'Rename Workspace',
        icon: 'edit',
        onSelect: () => ctx.beginRenameDesk?.(ctx.activeDesk)
      },
      {
        id: 'ctx-ws-icon',
        label: 'Choose Icon',
        icon: ctx.deskIcons?.[ctx.activeDesk],
        onSelect: () => ctx.openSettings?.()
      }
    ]
  })

  registry.register({
    id: 'compositor.workspace.system',
    region: 'workspace',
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
    id: 'compositor.workspace-tab.actions',
    region: 'workspace.tab',
    group: 'workspace',
    priority: 10,
    title: (ctx) => ctx.wsLabel?.(ctx.deskIndex) || '',
    items: (ctx) => {
      const active = ctx.activeDesk === ctx.deskIndex
      return [
        {
          id: 'ctx-ws-switch',
          label: active ? 'Active Workspace' : 'Switch to Workspace',
          icon: active ? 'check' : undefined,
          disabled: active,
          onSelect: () => ctx.switchDesk?.(ctx.deskIndex)
        },
        {
          id: 'ctx-ws-rename',
          label: 'Rename Workspace',
          icon: 'edit',
          onSelect: () => ctx.beginRenameDesk?.(ctx.deskIndex)
        },
        {
          id: 'ctx-ws-icon',
          label: 'Choose Icon',
          icon: ctx.deskIcons?.[ctx.deskIndex],
          onSelect: () => {
            if (ctx.deskIndex !== ctx.activeDesk) ctx.switchDesk?.(ctx.deskIndex)
            ctx.openSettings?.()
          }
        }
      ]
    }
  })

  registry.register({
    id: 'compositor.workspace-tab.reset',
    region: 'workspace.tab',
    group: 'reset',
    priority: 50,
    items: (ctx) => [
      {
        id: 'ctx-ws-reset',
        label: 'Reset Workspace',
        icon: 'maximize',
        onSelect: () => {
          if (ctx.deskIndex !== ctx.activeDesk) ctx.switchDesk?.(ctx.deskIndex)
          ctx.reset?.()
        }
      }
    ]
  })

  registry.register({
    id: 'compositor.workspace-tab.system',
    region: 'workspace.tab',
    group: 'system',
    priority: 100,
    items: (ctx) => [
      ctx.canReload
        ? { id: 'ctx-reload', label: 'Reload', icon: 'refresh-cw', hint: 'Alt+R', onSelect: () => ctx.reloadHost?.() }
        : null
    ]
  })

  registry.register({
    id: 'compositor.shell-bottom.actions',
    region: 'shell.bottom',
    group: 'workspace',
    priority: 10,
    title: 'Workspace bar',
    items: (ctx) => [
      {
        id: 'ctx-bottom-rename',
        label: 'Rename Workspace',
        icon: 'edit',
        onSelect: () => ctx.beginRenameDesk?.(ctx.activeDesk)
      },
      {
        id: 'ctx-bottom-icon',
        label: 'Choose Icon',
        icon: ctx.deskIcons?.[ctx.activeDesk],
        onSelect: () => ctx.openSettings?.()
      },
      {
        id: 'ctx-bottom-reset',
        label: ctx.hasPanes ? 'Reset Workspace' : 'Open Default Layout',
        icon: 'maximize',
        onSelect: () => ctx.reset?.()
      }
    ]
  })

  registry.register({
    id: 'compositor.shell-bottom.system',
    region: 'shell.bottom',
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
