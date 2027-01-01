// Canonical Horizon desktop settings schema shared (mirrored) with horizon-layout.
// Keys, defaults, sections, and labels must stay in sync across QML SettingsDialog
// and Svelte/Electrobun SettingsModal.
export const SETTINGS_BRAND = { name: 'TurtleOS Desktop', version: '0.0.1' }

export const SETTINGS_SECTIONS = [
  { id: 'workspace', group: 'Workspace', label: 'Workspace', description: 'Name and icon for the active workspace.', icon: 'layers' },
  { id: 'layout', group: 'Workspace', label: 'Layout', description: 'Stage actions for the current workspace — pin, split, move, close, or reset panes.', icon: 'panel-left' },
  { id: 'tabs', group: 'Workspace', label: 'Tabs', description: 'Tab strip behavior in every pane.', icon: 'panels-top-left' },
  { id: 'focus', group: 'Workspace', label: 'Focus & hover', description: 'Focused pane emphasis and hover dimming.', icon: 'focus' },
  { id: 'look', group: 'Appearance', label: 'Theme & wallpaper', description: 'Theme preset, surfaces, material, rim, and L0 wallpaper.', icon: 'palette' },
  { id: 'motion', group: 'Appearance', label: 'Motion', description: 'How panes, tabs, and workspaces move.', icon: 'sliders' },
  { id: 'shell', group: 'Shell', label: 'Shell', description: 'Status row, sidebars, and workspace strip.', icon: 'panel-left' },
  { id: 'dots', group: 'Shell', label: 'Workspace dots', description: 'Compact workspace indicators (dots mode only).', icon: 'grip' },
  { id: 'shortcuts', group: 'System', label: 'Shortcuts', description: 'Keyboard chords for layout and shell actions.', icon: 'keyboard' }
]

export const SETTINGS_SCHEMA = [
  { key: 'workspaceName', type: 'string', default: '' },
  { key: 'workspaceIcon', type: 'string', default: 'layers' },
  { key: 'themePresetId', type: 'string', default: 'turtle' },
  { key: 'colorScheme', type: 'select', default: 'dark', options: ['dark', 'light', 'system'] },
  { key: 'surfaceMaterial', type: 'select', default: 'solid', options: ['solid', 'glass'] },
  { key: 'glassBlur', type: 'number', default: 16, min: 0, max: 32, step: 1 },
  { key: 'glassSaturate', type: 'number', default: 145, min: 80, max: 220, step: 5 },
  { key: 'glassContrast', type: 'number', default: 106, min: 85, max: 130, step: 2 },
  { key: 'glassScrim', type: 'number', default: 40, min: 0, max: 85, step: 5 },
  { key: 'rim', type: 'select', default: 'hairline', options: ['lit', 'hairline'] },
  { key: 'baseBackdrop', type: 'select', default: 'theme', options: ['theme', 'aurora', 'ember', 'dusk', 'mountain', 'coastal', 'custom'] },
  { key: 'baseImageUrl', type: 'string', default: '' },
  { key: 'brandInsetLayers', type: 'boolean', default: true },
  { key: 'motionTier', type: 'select', default: 'full', options: ['full', 'reduced', 'none'] },
  { key: 'tabGeometryMs', type: 'number', default: 450, min: 0, max: 900, step: 10 },
  { key: 'tabCurve', type: 'select', default: 'softEaseOut', options: ['snappy', 'outExpo', 'easeOutCirc', 'softEaseOut', 'easeOutQuint', 'easeInOutCubic', 'quick'] },
  { key: 'slideCurve', type: 'select', default: 'outExpo', options: ['snappy', 'outExpo', 'easeOutCirc', 'softEaseOut', 'easeOutQuint', 'easeInOutCubic', 'quick'] },
  { key: 'hoverMs', type: 'number', default: 140, min: 0, max: 300, step: 10 },
  { key: 'collapseInactiveTabs', type: 'boolean', default: true },
  { key: 'collapseAllTabs', type: 'boolean', default: false },
  { key: 'hideTabBar', type: 'boolean', default: false },
  { key: 'hideToolbar', type: 'boolean', default: false },
  { key: 'hideStats', type: 'boolean', default: false },
  { key: 'dimOtherPanes', type: 'boolean', default: true },
  { key: 'dimHoverOpacity', type: 'number', default: 0.68, min: 0.4, max: 1, step: 0.01 },
  { key: 'highlightFocusedPane', type: 'boolean', default: true },
  { key: 'clockPosition', type: 'select', default: 'trailing', options: ['trailing', 'center'] },
  { key: 'showTopBarLogo', type: 'boolean', default: false },
  { key: 'showLeftSidebar', type: 'boolean', default: false },
  { key: 'showRightSidebar', type: 'boolean', default: false },
  { key: 'leftSidebarWidth', type: 'number', default: 260, min: 180, max: 560, step: 4 },
  { key: 'rightSidebarWidth', type: 'number', default: 260, min: 180, max: 560, step: 4 },
  { key: 'workspaceBarStyle', type: 'select', default: 'tabs', options: ['tabs', 'dots'] },
  { key: 'workspaceDotShape', type: 'select', default: 'square', options: ['square', 'round'] },
  { key: 'workspaceDotSize', type: 'number', default: 7, min: 4, max: 14, step: 1 },
  { key: 'workspaceDotGap', type: 'number', default: 4, min: 2, max: 16, step: 1 },
  { key: 'tabGap', type: 'number', default: 4, min: 0, max: 10, step: 1 },
  { key: 'tabH', type: 'number', default: 24, min: 22, max: 36, step: 1 },
  { key: 'toolbarH', type: 'number', default: 28, min: 22, max: 36, step: 1 },
  { key: 'pad', type: 'number', default: 6, min: 0, max: 16, step: 1 },
  { key: 'radius', type: 'number', default: 3, min: 0, max: 16, step: 1 },
  { key: 'shortcutOverrides', type: 'object', default: {} },
  { key: 'reload', type: 'action', default: null, platformOnly: ['web', 'electrobun'] },
  { key: 'devtools', type: 'action', default: null, platformOnly: ['web', 'electrobun'] },
  { key: 'browserZoom', type: 'action', default: null, platformOnly: ['web', 'electrobun'] }
]

export function sectionGroups() {
  return [...new Set(SETTINGS_SECTIONS.map((s) => s.group))]
}

export function defaultSettings() {
  const out = {}
  for (const entry of SETTINGS_SCHEMA) out[entry.key] = entry.default
  return out
}

export function schemaKeySet() {
  return new Set(SETTINGS_SCHEMA.map((s) => s.key))
}
