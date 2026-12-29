<script lang="ts">
	import { DEFAULT_SETTINGS, settings, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from '../../demoState.svelte.ts';
	import { CLOCK_LABELS, WORKSPACE_BAR_LABELS } from '../labels.js';
	import SettingsSection from '../components/SettingsSection.svelte';
	import SliderField from '../components/SliderField.svelte';
	import SwitchRow from '../components/SwitchRow.svelte';
	import SelectField from '../components/SelectField.svelte';

	const workspaceBarOptions = Object.entries(WORKSPACE_BAR_LABELS).map(([value, label]) => ({
		value,
		label
	}));

	const clockOptions = Object.entries(CLOCK_LABELS).map(([value, label]) => ({ value, label }));
</script>

<SettingsSection title="Status row">
	<SelectField
		label="Clock position"
		bind:value={settings.topBarClockPosition}
		options={clockOptions}
	/>
	<SwitchRow
		id="settings-topbar-logo"
		label="Show logo in status row"
		bind:checked={settings.showTopBarLogo}
	/>
</SettingsSection>

<SettingsSection title="Sidebars">
	<SwitchRow
		id="settings-left-sidebar"
		label="Show left sidebar"
		bind:checked={settings.showLeftSidebar}
	/>
	<SliderField
		label="Left sidebar width"
		bind:value={settings.leftSidebarWidth}
		defaultValue={DEFAULT_SETTINGS.leftSidebarWidth}
		min={SIDEBAR_MIN_WIDTH}
		max={SIDEBAR_MAX_WIDTH}
		step={4}
		format={(v) => `${v}px`}
	/>
	<SwitchRow
		id="settings-right-sidebar"
		label="Show right sidebar"
		bind:checked={settings.showRightSidebar}
	/>
	<SliderField
		label="Right sidebar width"
		bind:value={settings.rightSidebarWidth}
		defaultValue={DEFAULT_SETTINGS.rightSidebarWidth}
		min={SIDEBAR_MIN_WIDTH}
		max={SIDEBAR_MAX_WIDTH}
		step={4}
		format={(v) => `${v}px`}
	/>
</SettingsSection>

<SettingsSection
	title="Workspace strip"
	description="How desktops appear in the status row. Dot-specific options live under Workspace dots."
>
	<SelectField
		label="Workspace bar style"
		bind:value={settings.workspaceBarStyle}
		options={workspaceBarOptions}
	/>
</SettingsSection>
