<script lang="ts">
	import { DEFAULT_SETTINGS, settings } from '../../demoState.svelte.ts';
	import SettingsSection from '../components/SettingsSection.svelte';
	import SliderField from '../components/SliderField.svelte';
	import SwitchRow from '../components/SwitchRow.svelte';
</script>

<SettingsSection title="Split limits" description="Constraints passed to the layout engine.">
	<SliderField
		label="Minimum width ratio"
		bind:value={settings.minWidthRatio}
		defaultValue={DEFAULT_SETTINGS.minWidthRatio}
		min={0.05}
		max={0.2}
		step={0.01}
		format={(v) => v.toFixed(2)}
	/>
	<SliderField
		label="Minimum height ratio"
		bind:value={settings.minHeightRatio}
		defaultValue={DEFAULT_SETTINGS.minHeightRatio}
		min={0.05}
		max={0.3}
		step={0.01}
		format={(v) => v.toFixed(2)}
	/>
	<SliderField label="Maximum nesting depth" bind:value={settings.maxDepth}
		defaultValue={DEFAULT_SETTINGS.maxDepth} min={1} max={8} step={1} />
</SettingsSection>

<SettingsSection title="Interaction">
	<SwitchRow id="settings-disable-resize" label="Disable split resizing" bind:checked={settings.disableResizeSplits} />
</SettingsSection>
