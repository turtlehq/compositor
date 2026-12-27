import type { IconName } from '$lib/icons/iconCatalog.js';

export type SettingsPanelId =
	| 'shortcuts'
	| 'panes'
	| 'tabs'
	| 'focus'
	| 'theme'
	| 'shell'
	| 'workspace-dots';

export type SettingsNavGroupId = 'layout' | 'appearance' | 'shell';

export type SettingsNavItem = {
	id: SettingsPanelId;
	label: string;
	description: string;
	group: SettingsNavGroupId;
	icon: IconName;
};

export type SettingsNavGroup = {
	id: SettingsNavGroupId;
	label: string;
	items: SettingsNavItem[];
};

export const SETTINGS_NAV: SettingsNavItem[] = [
	{
		id: 'shortcuts',
		label: 'Shortcuts',
		description: 'Keyboard chords for layout and shell actions',
		group: 'layout',
		icon: 'keyboard'
	},
	{
		id: 'panes',
		label: 'Panes & splits',
		description: 'Split limits and resize behavior',
		group: 'layout',
		icon: 'columns-2'
	},
	{
		id: 'tabs',
		label: 'Tabs & chrome',
		description: 'Tab bars, pane toolbar, and dimensions',
		group: 'layout',
		icon: 'app-window'
	},
	{
		id: 'focus',
		label: 'Focus & hover',
		description: 'Focused pane emphasis and hover dimming',
		group: 'layout',
		icon: 'focus'
	},
	{
		id: 'theme',
		label: 'Theme & tokens',
		description: 'Presets, motion, accent, and spacing',
		group: 'appearance',
		icon: 'palette'
	},
	{
		id: 'shell',
		label: 'Desktop shell',
		description: 'Status row, sidebars, and workspace strip mode',
		group: 'shell',
		icon: 'panel-left'
	},
	{
		id: 'workspace-dots',
		label: 'Workspace dots',
		description: 'Compact workspace indicators (dots bar only)',
		group: 'shell',
		icon: 'grip'
	}
];

const GROUP_LABELS: Record<SettingsNavGroupId, string> = {
	layout: 'Layout',
	appearance: 'Appearance',
	shell: 'Shell'
};

const GROUP_ORDER: SettingsNavGroupId[] = ['layout', 'appearance', 'shell'];

export const SETTINGS_NAV_GROUPS: SettingsNavGroup[] = GROUP_ORDER.map((id) => ({
	id,
	label: GROUP_LABELS[id],
	items: SETTINGS_NAV.filter((item) => item.group === id)
}));

export function panelMeta(id: SettingsPanelId): SettingsNavItem {
	return SETTINGS_NAV.find((item) => item.id === id) ?? SETTINGS_NAV[0]!;
}
