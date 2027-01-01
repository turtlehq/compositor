// Central compositor contribution registries populated by domain modules.
import { createMenuRegistry, createSettingsRegistry } from '@turtle/svelte-qml/contributions.js'
import { registerWorkspaceMenuContributions } from './workspace-menu.js'
import { registerShellMenuContributions } from './shell-menu.js'
import { registerNavigatorMenuContributions } from './navigator-menu.js'
import { registerPaneMenuContributions } from './pane-menu.js'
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
registerCompositorSettingsContributions(settingsRegistry)

export { BUILTIN_SETTING_SECTION_IDS }
