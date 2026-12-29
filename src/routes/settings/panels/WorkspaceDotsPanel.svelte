<script lang="ts">
	import { DEFAULT_SETTINGS, settings } from '../../demoState.svelte.ts';
	import { DOT_SHAPE_LABELS } from '../labels.js';
	import SettingsSection from '../components/SettingsSection.svelte';
	import SliderField from '../components/SliderField.svelte';
	import SwitchRow from '../components/SwitchRow.svelte';
	import SelectField from '../components/SelectField.svelte';
	import ColorField from '../components/ColorField.svelte';

	const dotsMode = $derived(settings.workspaceBarStyle === 'dots');
	const shapeOptions = Object.entries(DOT_SHAPE_LABELS).map(([value, label]) => ({ value, label }));
</script>

{#if !dotsMode}
	<p class="settings-panel-hint settings-panel-hint--warn">
		Workspace bar is not in dots mode. Switch to <strong>Dots (compact)</strong> under Desktop shell to
		use these controls.
	</p>
{/if}

<SettingsSection title="Behavior" description="Only applies when the workspace bar uses dots.">
	<SwitchRow
		id="settings-dots-hover"
		label="Show + and close on hover"
		bind:checked={settings.workspaceDotsHoverActions}
		disabled={!dotsMode}
	/>
	<SwitchRow
		id="settings-dots-autohide"
		label="Auto-hide dots"
		description="Hide until hover, focus, or shortly after switching desktops."
		bind:checked={settings.workspaceDotsAutoHide}
		disabled={!dotsMode}
	/>
</SettingsSection>

<SettingsSection title="Appearance">
	<SelectField
		label="Shape"
		bind:value={settings.workspaceDotShape}
		options={shapeOptions}
		disabled={!dotsMode}
	/>
	<ColorField
		label="Inactive color"
		bind:value={settings.workspaceDotInactiveColor}
		disabled={!dotsMode}
	/>
	<ColorField
		label="Active color"
		bind:value={settings.workspaceDotActiveColor}
		disabled={!dotsMode}
	/>
	<SliderField
		label="Inactive opacity"
		bind:value={settings.workspaceDotInactiveOpacity}
		defaultValue={DEFAULT_SETTINGS.workspaceDotInactiveOpacity}
		min={0.1}
		max={1}
		step={0.01}
		disabled={!dotsMode}
		format={(v) => v.toFixed(2)}
	/>
	<SliderField
		label="Active opacity"
		bind:value={settings.workspaceDotActiveOpacity}
		defaultValue={DEFAULT_SETTINGS.workspaceDotActiveOpacity}
		min={0.1}
		max={1}
		step={0.01}
		disabled={!dotsMode}
		format={(v) => v.toFixed(2)}
	/>
</SettingsSection>

<SettingsSection title="Sizing">
	<SliderField
		label="Dot size"
		bind:value={settings.workspaceDotSize}
		defaultValue={DEFAULT_SETTINGS.workspaceDotSize}
		min={4}
		max={14}
		step={1}
		disabled={!dotsMode}
		format={(v) => `${v}px`}
	/>
	<SliderField
		label="Active width"
		bind:value={settings.workspaceDotActiveWidth}
		defaultValue={DEFAULT_SETTINGS.workspaceDotActiveWidth}
		min={6}
		max={32}
		step={1}
		disabled={!dotsMode}
		format={(v) => `${v}px`}
	/>
	<SliderField
		label="Gap"
		bind:value={settings.workspaceDotGap}
		defaultValue={DEFAULT_SETTINGS.workspaceDotGap}
		min={2}
		max={20}
		step={1}
		disabled={!dotsMode}
		format={(v) => `${v}px`}
	/>
</SettingsSection>

<style>
	.settings-panel-hint {
		margin: 0 0 0.85rem;
		font-size: 0.74rem;
		color: var(--hl-muted, #8b949e);
		line-height: 1.45;
	}

	.settings-panel-hint--warn {
		padding: 0.5rem 0.65rem;
		border-radius: 6px;
		border: 1px solid color-mix(in srgb, var(--hl-local-accent, #3db8ff) 35%, transparent);
		background: color-mix(in srgb, var(--hl-local-accent, #3db8ff) 8%, transparent);
	}
</style>
