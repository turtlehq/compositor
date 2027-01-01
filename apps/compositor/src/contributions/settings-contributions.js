// Registers the canonical compositor settings schema into the core settings
// contribution registry, partitioned by owning domain section.
// Keeps ../settings/settings-schema.js untouched for byte-parity with horizon-layout.
import { SETTINGS_SECTIONS, SETTINGS_SCHEMA } from '../settings/settings-schema.js'

const FIELD_SECTION_BY_KEY = {
  workspaceName: 'workspace',
  workspaceIcon: 'workspace',
  themePresetId: 'look',
  colorScheme: 'look',
  surfaceMaterial: 'look',
  glassBlur: 'look',
  glassSaturate: 'look',
  glassContrast: 'look',
  glassScrim: 'look',
  rim: 'look',
  baseBackdrop: 'look',
  baseImageUrl: 'look',
  brandInsetLayers: 'look',
  pad: 'look',
  radius: 'look',
  motionTier: 'motion',
  tabGeometryMs: 'motion',
  tabCurve: 'motion',
  slideCurve: 'motion',
  hoverMs: 'motion',
  collapseInactiveTabs: 'tabs',
  collapseAllTabs: 'tabs',
  hideTabBar: 'tabs',
  hideToolbar: 'tabs',
  hideStats: 'tabs',
  tabGap: 'tabs',
  tabH: 'tabs',
  toolbarH: 'tabs',
  dimOtherPanes: 'focus',
  dimHoverOpacity: 'focus',
  highlightFocusedPane: 'focus',
  clockPosition: 'shell',
  showTopBarLogo: 'shell',
  showLeftSidebar: 'shell',
  showRightSidebar: 'shell',
  leftSidebarWidth: 'shell',
  rightSidebarWidth: 'shell',
  reload: 'shell',
  devtools: 'shell',
  browserZoom: 'shell',
  workspaceBarStyle: 'dots',
  workspaceDotShape: 'dots',
  workspaceDotSize: 'dots',
  workspaceDotGap: 'dots',
  shortcutOverrides: 'shortcuts'
}

const FIELD_MENU_META = {
  collapseInactiveTabs: {
    scope: 'component',
    surfaces: ['pane.tab', 'pane.bar', 'pin.bar'],
    menuId: 'ctx-collapse-tabs',
    menuLabel: 'Collapse inactive tabs',
    menuOrder: 10
  },
  collapseAllTabs: {
    scope: 'component',
    surfaces: ['pane.tab', 'pane.bar', 'pin.bar'],
    menuId: 'ctx-collapse-all-tabs',
    menuLabel: 'All tabs as icons',
    menuOrder: 20
  },
  hideTabBar: {
    scope: 'component',
    surfaces: ['pane.tab', 'pane.bar'],
    menuId: 'ctx-hide-tab-bar',
    menuLabel: 'Hide tab bar',
    menuOrder: 30
  },
  hideToolbar: {
    scope: 'component',
    surfaces: ['pane.tab', 'pane.bar'],
    menuId: 'ctx-hide-toolbar',
    menuLabel: 'Hide toolbar',
    menuOrder: 40
  }
}

const RAIL_COMPONENT_FIELDS = [
  {
    key: 'railPosition',
    label: 'Icon rail position',
    type: 'select',
    default: 'left',
    section: 'shell',
    scope: 'component',
    options: [
      { value: 'left', label: 'Left' },
      { value: 'bottom', label: 'Bottom' },
      { value: 'right', label: 'Right' }
    ],
    surfaces: ['rail.bar'],
    menuMode: 'segmented',
    menuId: 'ctx-rail-pos',
    menuLabel: 'Rail position',
    menuOrder: 10
  },
  {
    key: 'mirrorSidebarsWithRail',
    label: 'Mirror sidebars when rail is on right',
    type: 'boolean',
    default: true,
    section: 'shell',
    scope: 'component',
    surfaces: ['rail.bar'],
    menuId: 'ctx-rail-mirror-sidebars',
    menuLabel: 'Mirror sidebars on right',
    menuOrder: 20
  }
]

export const BUILTIN_SETTING_SECTION_IDS = new Set(SETTINGS_SECTIONS.map((s) => s.id))

export function registerCompositorSettingsContributions(registry) {
  for (let i = 0; i < SETTINGS_SECTIONS.length; i++) {
    const section = SETTINGS_SECTIONS[i]
    const fields = SETTINGS_SCHEMA
      .filter((entry) => FIELD_SECTION_BY_KEY[entry.key] === section.id)
      .map((entry) => (FIELD_MENU_META[entry.key] ? { ...entry, ...FIELD_MENU_META[entry.key] } : entry))
    registry.register({
      id: `compositor.${section.id}`,
      section: { ...section, order: i * 10 },
      fields
    })
  }
  registry.register({
    id: 'compositor.shell.rail',
    fields: RAIL_COMPONENT_FIELDS
  })
}
