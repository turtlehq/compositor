<script lang="ts">
	import { THEME_PRESETS } from '$lib/theme/index.js';
	import { DEFAULT_SETTINGS, persistSettings, settings } from '../../demoState.svelte.ts';
	import { COLOR_SCHEME_LABELS, MOTION_LABELS, SURFACE_MATERIAL_LABELS, TAB_CURVE_LABELS } from '../labels.js';
	import SettingsSection from '../components/SettingsSection.svelte';
	import SliderField from '../components/SliderField.svelte';
	import SelectField from '../components/SelectField.svelte';
	import ColorField from '../components/ColorField.svelte';
	import SwitchRow from '../components/SwitchRow.svelte';
	import WallpaperPicker from '../components/WallpaperPicker.svelte';

	const themeOptions = $derived(
		THEME_PRESETS.map((preset) => ({ value: preset.id, label: preset.name }))
	);

	const colorSchemeOptions = Object.entries(COLOR_SCHEME_LABELS).map(([value, label]) => ({
		value,
		label
	}));

	const motionOptions = Object.entries(MOTION_LABELS).map(([value, label]) => ({ value, label }));
	const tabCurveOptions = Object.entries(TAB_CURVE_LABELS).map(([value, label]) => ({ value, label }));

	const materialOptions = Object.entries(SURFACE_MATERIAL_LABELS).map(([value, label]) => ({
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
		defaultValue={DEFAULT_SETTINGS.glassBlur}
			min={0}
			max={32}
			step={1}
			format={(v) => `${v}px`}
		/>
		<SliderField
			label="Glass saturation"
			bind:value={settings.glassSaturate}
		defaultValue={DEFAULT_SETTINGS.glassSaturate}
			min={80}
			max={220}
			step={5}
			format={(v) => `${v}%`}
		/>
		<SliderField
			label="Glass contrast"
			bind:value={settings.glassContrast}
		defaultValue={DEFAULT_SETTINGS.glassContrast}
			min={85}
			max={130}
			step={2}
			format={(v) => `${v}%`}
		/>
		<SliderField
			label="Glass scrim"
			description="Theme-derived smoky tint behind frosted glass for text legibility over bright wallpapers."
			bind:value={settings.glassScrim}
		defaultValue={DEFAULT_SETTINGS.glassScrim}
			min={0}
			max={85}
			step={5}
			format={(v) => `${v}%`}
		/>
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
	<SliderField
		label="Tab geometry duration"
		description="How long tab and active-pill layout changes take (ms). Reduced/none motion bypasses this."
		bind:value={settings.tabGeometryMs}
		defaultValue={DEFAULT_SETTINGS.tabGeometryMs}
		min={0}
		max={600}
		step={10}
		format={(v) => `${v}ms`}
	/>
	<SliderField
		label="Group switch duration"
		description="Reveal-underneath slide length when switching group tabs (ms)."
		bind:value={settings.groupSwitchMs}
		defaultValue={DEFAULT_SETTINGS.groupSwitchMs}
		min={0}
		max={900}
		step={10}
		format={(v) => `${v}ms`}
	/>
	<SelectField
		label="Tab motion curve"
		description="Easing curve shared with TurtleOS grouped tabs."
		bind:value={settings.tabCurve}
		options={tabCurveOptions}
		onValueChange={() => persistSettings()}
	/>
	<SliderField
		label="Hover emphasis duration"
		description="Inactive tab hover fade (ms)."
		bind:value={settings.hoverMs}
		defaultValue={DEFAULT_SETTINGS.hoverMs}
		min={0}
		max={300}
		step={10}
		format={(v) => `${v}ms`}
	/>
	<ColorField label="Accent color" bind:value={settings.accent} />
</SettingsSection>

<SettingsSection
	title="Wallpaper"
	description="Root layer (L0) background behind all surfaces — a theme fill, mesh glow, photo, or your own image."
>
	<WallpaperPicker />
</SettingsSection>

<SettingsSection
	title="Layout tokens"
	description="Spacing and corner radii for the shell, panes, and tabs."
>
	<SliderField
		label="Outer padding"
		bind:value={settings.pad}
		defaultValue={DEFAULT_SETTINGS.pad}
		min={0}
		max={16}
		step={1}
		format={(v) => `${v}px`}
	/>
	<SliderField
		label="Corner radius"
		bind:value={settings.radius}
		defaultValue={DEFAULT_SETTINGS.radius}
		min={0}
		max={16}
		step={1}
		format={(v) => `${v}px`}
	/>
</SettingsSection>
