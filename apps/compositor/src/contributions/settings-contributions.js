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

export const BUILTIN_SETTING_SECTION_IDS = new Set(SETTINGS_SECTIONS.map((s) => s.id))

export function registerCompositorSettingsContributions(registry) {
  for (let i = 0; i < SETTINGS_SECTIONS.length; i++) {
    const section = SETTINGS_SECTIONS[i]
    const fields = SETTINGS_SCHEMA.filter((entry) => FIELD_SECTION_BY_KEY[entry.key] === section.id)
    registry.register({
      id: `compositor.${section.id}`,
      section: { ...section, order: i * 10 },
      fields
    })
  }
}
