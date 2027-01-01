// Command palette preset rows (region command.palette, ADR-0019).

export function registerCommandPaletteContributions(registry) {
  registry.register({
    id: 'compositor.command-palette.presets',
    region: 'command.palette',
    group: 'presets',
    priority: 20,
    items: () => [
      {
        id: 'palette-sidebar-both',
        label: 'Toggle both sidebars',
        command: 'sidebar.toggle',
        args: { side: 'both' },
        paletteKey: 'sidebar-both'
      },
      {
        id: 'palette-sidebar-left',
        label: 'Toggle left sidebar',
        command: 'sidebar.toggle',
        args: { side: 'left' },
        paletteKey: 'sidebar-left'
      },
      {
        id: 'palette-sidebar-right',
        label: 'Toggle right sidebar',
        command: 'sidebar.toggle',
        args: { side: 'right' },
        paletteKey: 'sidebar-right'
      },
      {
        id: 'palette-ws-prev',
        label: 'Switch to previous workspace',
        command: 'workspace.switch',
        args: { delta: -1 },
        paletteKey: 'ws-prev'
      },
      {
        id: 'palette-ws-next',
        label: 'Switch to next workspace',
        command: 'workspace.switch',
        args: { delta: 1 },
        paletteKey: 'ws-next'
      },
      {
        id: 'palette-lens-prev',
        label: 'Previous lens',
        command: 'lens.step',
        args: { delta: -1 },
        paletteKey: 'lens-prev'
      },
      {
        id: 'palette-lens-next',
        label: 'Next lens',
        command: 'lens.step',
        args: { delta: 1 },
        paletteKey: 'lens-next'
      }
    ]
  })
}