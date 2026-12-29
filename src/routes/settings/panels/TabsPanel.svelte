<script lang="ts">
	import { DEFAULT_SETTINGS, settings } from '../../demoState.svelte.ts';
	import { STYLE_LABELS } from '../labels.js';
	import SettingsSection from '../components/SettingsSection.svelte';
	import SliderField from '../components/SliderField.svelte';
	import SwitchRow from '../components/SwitchRow.svelte';
	import SelectField from '../components/SelectField.svelte';

	const styleOptions = Object.entries(STYLE_LABELS).map(([value, label]) => ({ value, label }));
</script>

<SettingsSection title="Tab bar">
	<SwitchRow
		id="settings-disable-dnd"
		label="Disable tab drag & drop"
		bind:checked={settings.disableDragAndDrop}
	/>
	<SwitchRow
		id="settings-hide-tabs"
		label="Hide pane tab bars"
		description="Hides tab rows inside panes. The status row stays visible."
		bind:checked={settings.hideTabBar}
	/>
	<SwitchRow id="settings-keep-alive" label="Keep tabs alive" bind:checked={settings.keepAlive} />
	<SwitchRow
		id="settings-tab-cycle"
		label="Tab cycle buttons"
		bind:checked={settings.tabCycleButtons}
	/>
	<SwitchRow
		id="settings-full-width-tabs"
		label="Full-width tabs"
		description="Distribute tabs evenly across each pane tab bar."
		bind:checked={settings.fullWidthTabs}
	/>
	<SwitchRow
		id="settings-single-tab-fw"
		label="Expand single-tab panes"
		bind:checked={settings.singleTabFullWidth}
	/>
	<SwitchRow
		id="settings-collapse-inactive-tabs"
		label="Collapse inactive tabs"
		description="Unselected tabs shrink to an icon; the active tab expands with its title."
		bind:checked={settings.collapseInactiveTabs}
	/>
</SettingsSection>

<SettingsSection title="Tab appearance">
	<SelectField label="Selected tab style" bind:value={settings.style} options={styleOptions} />
</SettingsSection>

<SettingsSection title="Dimensions">
	<SliderField
		label="Tab gap"
		bind:value={settings.tabGap}
		defaultValue={DEFAULT_SETTINGS.tabGap}
		min={0}
		max={10}
		step={1}
		format={(v) => `${v}px`}
	/>
	<SliderField
		label="Tab height"
		bind:value={settings.tabH}
		defaultValue={DEFAULT_SETTINGS.tabH}
		min={22}
		max={36}
		step={1}
		format={(v) => `${v}px`}
	/>
	<SliderField
		label="Toolbar height"
		bind:value={settings.toolbarH}
		defaultValue={DEFAULT_SETTINGS.toolbarH}
		min={22}
		max={36}
		step={1}
		format={(v) => `${v}px`}
	/>
</SettingsSection>
