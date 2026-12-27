<script lang="ts">
	import { THEME_PRESETS } from '$lib/theme/index.js';
	import { persistSettings, settings } from '../../demoState.svelte.ts';
	import {
		BASE_BACKDROP_LABELS,
		COLOR_SCHEME_LABELS,
		MOTION_LABELS,
		SURFACE_MATERIAL_LABELS
	} from '../labels.js';
	import SettingsSection from '../components/SettingsSection.svelte';
	import SettingsRow from '../components/SettingsRow.svelte';
	import SliderField from '../components/SliderField.svelte';
	import SelectField from '../components/SelectField.svelte';
	import ColorField from '../components/ColorField.svelte';
	import SwitchRow from '../components/SwitchRow.svelte';
	import { Input } from '$ui/input/index.js';

	const themeOptions = $derived(
		THEME_PRESETS.map((preset) => ({ value: preset.id, label: preset.name }))
	);

	const colorSchemeOptions = Object.entries(COLOR_SCHEME_LABELS).map(([value, label]) => ({
		value,
		label
	}));

	const motionOptions = Object.entries(MOTION_LABELS).map(([value, label]) => ({ value, label }));

	const materialOptions = Object.entries(SURFACE_MATERIAL_LABELS).map(([value, label]) => ({
		value,
		label
	}));

	const backdropOptions = Object.entries(BASE_BACKDROP_LABELS).map(([value, label]) => ({
		value,
		label
	}));
</script>

<SettingsSection title="Theme">
	<SelectField
		label="Theme preset"
		bind:value={settings.themePresetId}
		options={themeOptions}
		onValueChange={() => persistSettings()}
	/>
	<SelectField
		label="Color scheme"
		bind:value={settings.colorScheme}
		options={colorSchemeOptions}
		onValueChange={() => persistSettings()}
	/>
	<SelectField
		label="Surface material"
		description="Solid opaque layers or translucent frosted glass that blends with the base backdrop."
		bind:value={settings.surfaceMaterial}
		options={materialOptions}
	/>
	{#if settings.surfaceMaterial === 'glass'}
		<SliderField
			label="Glass blur"
			bind:value={settings.glassBlur}
			min={0}
			max={32}
			step={1}
			format={(v) => `${v}px`}
		/>
		<SliderField
			label="Glass saturation"
			bind:value={settings.glassSaturate}
			min={80}
			max={220}
			step={5}
			format={(v) => `${v}%`}
		/>
		<SliderField
			label="Glass contrast"
			bind:value={settings.glassContrast}
			min={85}
			max={130}
			step={2}
			format={(v) => `${v}%`}
		/>
		<SliderField
			label="Glass scrim"
			description="Theme-derived smoky tint behind frosted glass for text legibility over bright wallpapers."
			bind:value={settings.glassScrim}
			min={0}
			max={85}
			step={5}
			format={(v) => `${v}%`}
		/>
	{/if}
	<SelectField
		label="Base backdrop"
		description="Root layer (L0) fill behind all surfaces."
		bind:value={settings.baseBackdrop}
		options={backdropOptions}
	/>
	{#if settings.baseBackdrop === 'custom'}
		<SettingsRow
			label="Background image URL"
			description="Paste an image URL or data:image URI for the L0 root backdrop."
		>
			<Input
				type="url"
				placeholder="https://… or data:image/…"
				class="h-7 text-xs"
				bind:value={settings.baseImageUrl}
			/>
		</SettingsRow>
	{/if}
	<SwitchRow
		id="settings-brand-inset-layers"
		label="Inset layer hierarchy (brand)"
		description="Back layers darker, front layers lighter; exact outer = inner + gap radii; no static shadows."
		bind:checked={settings.brandInsetLayers}
	/>
	<SwitchRow
		id="settings-inset-hierarchy"
		label="Inset nested group panes"
		description="Pad grouped panes so a layout-within-a-layout reads as its own region."
		bind:checked={settings.insetHierarchy}
	/>
	<SelectField label="Motion" bind:value={settings.motion} options={motionOptions} />
	<ColorField label="Accent color" bind:value={settings.accent} />
</SettingsSection>

<SettingsSection title="Layout tokens" description="Spacing and corner radii for the shell, panes, and tabs.">
	<SliderField
		label="Outer padding"
		bind:value={settings.pad}
		min={0}
		max={16}
		step={1}
		format={(v) => `${v}px`}
	/>
	<SliderField
		label="Corner radius"
		bind:value={settings.radius}
		min={0}
		max={16}
		step={1}
		format={(v) => `${v}px`}
	/>
</SettingsSection>
