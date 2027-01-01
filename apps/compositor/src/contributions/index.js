// Central compositor contribution registries populated by domain modules.
import {
  createMenuRegistry,
  createSettingsRegistry,
  registerSettingsMenuBridge
} from '@turtle/svelte-qml/contributions.js'
import { registerWorkspaceMenuContributions } from './workspace-menu.js'
import { registerShellMenuContributions } from './shell-menu.js'
import { registerNavigatorMenuContributions } from './navigator-menu.js'
import { registerPaneMenuContributions } from './pane-menu.js'
import { registerCommandPaletteContributions } from './command-palette-menu.js'
import {
  registerCompositorSettingsContributions,
  BUILTIN_SETTING_SECTION_IDS
} from './settings-contributions.js'

export const menuRegistry = createMenuRegistry()
export const settingsRegistry = createSettingsRegistry()

registerWorkspaceMenuContributions(menuRegistry)
registerShellMenuContributions(menuRegistry)
registerNavigatorMenuContributions(menuRegistry)
registerPaneMenuContributions(menuRegistry)
registerCommandPaletteContributions(menuRegistry)
registerCompositorSettingsContributions(settingsRegistry)

registerSettingsMenuBridge(menuRegistry, settingsRegistry, [
  {
    id: 'compositor.bridge.rail-bar',
    region: 'rail.bar',
    title: 'Rail',
    group: 'rail-settings',
    priority: 50,
    sectionId: 'shell',
    settingsLabel: 'Shell Settings...'
  },
  {
    id: 'compositor.bridge.pane-tab',
    region: 'pane.tab',
    group: 'tab-settings',
    priority: 80,
    sectionId: 'tabs',
    settingsLabel: 'Tab Settings...'
  },
  {
    id: 'compositor.bridge.pane-bar',
    region: 'pane.bar',
    group: 'tab-settings',
    priority: 80,
    sectionId: 'tabs',
    settingsLabel: 'Tab Settings...'
  },
  {
    id: 'compositor.bridge.pin-bar',
    region: 'pin.bar',
    group: 'tab-settings',
    priority: 80,
    sectionId: 'tabs',
    settingsLabel: 'Tab Settings...'
  }
])

export { BUILTIN_SETTING_SECTION_IDS }
