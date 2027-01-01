<script lang="ts">
	import { DEFAULT_SETTINGS, settings } from '../../demoState.svelte.ts';
	import SettingsSection from '../components/SettingsSection.svelte';
	import SliderField from '../components/SliderField.svelte';
	import SwitchRow from '../components/SwitchRow.svelte';
	import ColorField from '../components/ColorField.svelte';

	const focusOn = $derived(settings.highlightFocusedPane);
	const dimOn = $derived(settings.dimOtherPanes);
</script>

<SettingsSection
	title="Hover dimming"
	description="De-emphasize panes you are not pointing at."
>
	<SwitchRow id="settings-dim-panes" label="Dim other panes on hover" bind:checked={settings.dimOtherPanes} />
	<SliderField
		label="Hover dim opacity"
		bind:value={settings.dimHoverOpacity}
		defaultValue={DEFAULT_SETTINGS.dimHoverOpacity}
		min={0.4}
		max={1}
		step={0.01}
		disabled={!dimOn}
		format={(v) => v.toFixed(2)}
	/>
</SettingsSection>

<SettingsSection
	title="Pane focus"
	description="Unfocused panes use a neutral tab edge; the focused pane keeps the accent."
>
	<SwitchRow
		id="settings-highlight-pane"
		label="Highlight focused pane"
		bind:checked={settings.highlightFocusedPane}
	/>
	<ColorField
		label="Inactive tab edge"
		bind:value={settings.inactivePaneTabEdge}
		disabled={!focusOn}
	/>
	<SliderField
		label="Inactive surface lightness"
		bind:value={settings.inactivePaneSurfaceMix}
		defaultValue={DEFAULT_SETTINGS.inactivePaneSurfaceMix}
		min={35}
		max={100}
		step={1}
		disabled={!focusOn}
		format={(v) => `${v}%`}
	/>
	<SliderField
		label="Inactive pane brightness"
		bind:value={settings.inactivePaneBrightness}
		defaultValue={DEFAULT_SETTINGS.inactivePaneBrightness}
		min={0.65}
		max={1}
		step={0.01}
		disabled={!focusOn}
		format={(v) => v.toFixed(2)}
	/>
</SettingsSection>
