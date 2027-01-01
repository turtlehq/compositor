<script lang="ts">
	import { onMount } from 'svelte';
	import { persistSettings, settings } from '../../demoState.svelte.ts';
	import {
		WALLPAPER_PRESETS,
		getWallpaperUrl,
		readWallpaperFile,
		type WallpaperPresetId
	} from '../../wallpapers.ts';
	import type { BaseBackdropPreset } from '../../demoState.svelte.ts';
	import { BASE_BACKDROP_LABELS } from '../labels.js';
	import SettingsRow from './SettingsRow.svelte';
	import { Button } from '$ui/button/index.js';
	import { Input } from '$ui/input/index.js';

	/** CSS previews mirroring `[data-hl-backdrop=…]` in `horizon-layout.css`. */
	const GRADIENT_PREVIEWS: Record<string, string> = {
		theme: 'linear-gradient(135deg, var(--hl-layer-2), var(--hl-layer-0))',
		aurora:
			'radial-gradient(circle at 18% 22%, oklch(0.55 0.16 175 / 0.72), transparent 58%), radial-gradient(circle at 82% 28%, oklch(0.52 0.17 245 / 0.68), transparent 60%), radial-gradient(circle at 52% 88%, oklch(0.45 0.14 295 / 0.62), transparent 64%), var(--hl-layer-0)',
		ember:
			'radial-gradient(circle at 22% 76%, oklch(0.56 0.18 42 / 0.72), transparent 58%), radial-gradient(circle at 78% 24%, oklch(0.48 0.16 18 / 0.66), transparent 58%), radial-gradient(circle at 56% 52%, oklch(0.42 0.1 65 / 0.58), transparent 62%), var(--hl-layer-0)',
		dusk: 'radial-gradient(circle at 15% 25%, oklch(0.5 0.17 280 / 0.72), transparent 58%), radial-gradient(circle at 85% 75%, oklch(0.56 0.16 340 / 0.66), transparent 60%), radial-gradient(circle at 50% 45%, oklch(0.42 0.14 235 / 0.6), transparent 64%), var(--hl-layer-0)'
	};

	const GRADIENT_TILES: BaseBackdropPreset[] = ['theme', 'aurora', 'ember', 'dusk'];
	const PHOTO_IDS = WALLPAPER_PRESETS.map((preset) => preset.id);

	let photoPreviews = $state<Partial<Record<WallpaperPresetId, string>>>({});
	let fileInput: HTMLInputElement | undefined = $state();
	let uploading = $state(false);
	let uploadError = $state('');

	onMount(() => {
		for (const id of PHOTO_IDS) {
			photoPreviews[id] = getWallpaperUrl(id);
		}
	});

	const customPreview = $derived(
		settings.baseImageUrl.trim()
			? `url("${settings.baseImageUrl.trim().replaceAll('"', '\\"')}")`
			: ''
	);

	function selectBackdrop(id: BaseBackdropPreset) {
		if (id === 'custom' && !settings.baseImageUrl.trim()) {
			fileInput?.click();
			return;
		}
		settings.baseBackdrop = id;
		persistSettings();
	}

	function openPicker() {
		uploadError = '';
		fileInput?.click();
	}

	async function handleFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		uploading = true;
		uploadError = '';
		try {
			const url = await readWallpaperFile(file);
			settings.baseImageUrl = url;
			settings.baseImageName = file.name;
			settings.baseBackdrop = 'custom';
			persistSettings();
		} catch {
			uploadError = 'Could not read that image. Try a PNG, JPEG, or WebP file.';
		} finally {
			uploading = false;
		}
	}

	function handleUrlInput() {
		if (settings.baseImageUrl.trim()) {
			settings.baseImageName = '';
			settings.baseBackdrop = 'custom';
			persistSettings();
		}
	}
</script>

<div class="wallpaper-picker">
	<div class="wallpaper-grid" role="group" aria-label="Wallpaper">
		{#each GRADIENT_TILES as id (id)}
			<button
				type="button"
				class="wallpaper-tile"
				class:wallpaper-tile--active={settings.baseBackdrop === id}
				aria-pressed={settings.baseBackdrop === id}
				onclick={() => selectBackdrop(id)}
			>
				<span class="wallpaper-tile__preview" style:background-image={GRADIENT_PREVIEWS[id]}></span>
				<span class="wallpaper-tile__label">{BASE_BACKDROP_LABELS[id]}</span>
			</button>
		{/each}
		{#each WALLPAPER_PRESETS as preset (preset.id)}
			<button
				type="button"
				class="wallpaper-tile"
				class:wallpaper-tile--active={settings.baseBackdrop === preset.id}
				aria-pressed={settings.baseBackdrop === preset.id}
				onclick={() => selectBackdrop(preset.id)}
			>
				<span
					class="wallpaper-tile__preview"
					style:background-image={photoPreviews[preset.id] ?? 'none'}
				></span>
				<span class="wallpaper-tile__label">{preset.label}</span>
			</button>
		{/each}
		<button
			type="button"
			class="wallpaper-tile"
			class:wallpaper-tile--active={settings.baseBackdrop === 'custom'}
			aria-pressed={settings.baseBackdrop === 'custom'}
			onclick={() => selectBackdrop('custom')}
		>
			<span
				class="wallpaper-tile__preview wallpaper-tile__preview--custom"
				class:wallpaper-tile__preview--has-image={!!customPreview}
				style:background-image={customPreview || undefined}
			>
				{#if !customPreview}
					<span class="wallpaper-tile__hint">Upload</span>
				{/if}
			</span>
			<span class="wallpaper-tile__label">
				{customPreview ? settings.baseImageName || BASE_BACKDROP_LABELS.custom : 'Custom image'}
			</span>
		</button>
	</div>

	<SettingsRow
		label="Upload a wallpaper"
		description={settings.baseImageName
			? `Using ${settings.baseImageName}.`
			: 'Pick a PNG, JPEG, or WebP from your computer. Large images are resized to fit.'}
	>
		<div class="wallpaper-upload">
			<input
				bind:this={fileInput}
				type="file"
				accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
				class="sr-only"
				aria-label="Choose wallpaper image file"
				onchange={handleFile}
			/>
			<Button variant="secondary" size="sm" disabled={uploading} onclick={openPicker}>
				{uploading ? 'Reading…' : 'Upload image…'}
			</Button>
		</div>
	</SettingsRow>
	{#if uploadError}
		<p class="wallpaper-error" role="alert">{uploadError}</p>
	{/if}

	<SettingsRow
		label="Image URL"
		description="Or paste an image URL / data:image URI for the L0 root backdrop."
	>
		<Input
			type="url"
			placeholder="https://… or data:image/…"
			class="h-7 text-xs"
			bind:value={settings.baseImageUrl}
			oninput={handleUrlInput}
		/>
	</SettingsRow>
</div>

<style>
	.wallpaper-picker {
		display: flex;
		flex-direction: column;
	}

	.wallpaper-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
		gap: 0.5rem;
		padding: 0.75rem;
		border-bottom: 1px solid color-mix(in srgb, var(--hl-frame, #5a6570) 30%, transparent);
	}

	.wallpaper-tile {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		padding: 0;
		border: 1px solid var(--hl-border-subtle, color-mix(in srgb, var(--hl-frame) 35%, transparent));
		border-radius: calc(var(--hl-radius, 3px) + 3px);
		background: transparent;
		color: var(--hl-fg, #e6e9ec);
		font: inherit;
		text-align: left;
		cursor: pointer;
		overflow: hidden;
		transition: border-color 120ms ease;
	}

	.wallpaper-tile:hover {
		border-color: var(--hl-border-hover, color-mix(in srgb, var(--hl-frame) 65%, transparent));
	}

	.wallpaper-tile:focus-visible {
		outline: 2px solid var(--hl-local-accent, var(--hl-accent, #3db8ff));
		outline-offset: 1px;
	}

	.wallpaper-tile--active {
		border-color: var(--hl-local-accent, var(--hl-accent, #3db8ff));
	}

	.wallpaper-tile__preview {
		display: block;
		aspect-ratio: 16 / 10;
		width: 100%;
		background-color: var(--hl-layer-0, #000000);
		background-size: cover;
		background-position: center;
	}

	.wallpaper-tile__preview--custom {
		display: flex;
		align-items: center;
		justify-content: center;
		background-image: none;
		border-bottom: 1px dashed color-mix(in srgb, var(--hl-frame, #5a6570) 55%, transparent);
		box-sizing: border-box;
	}

	.wallpaper-tile__preview--custom.wallpaper-tile__preview--has-image {
		border-bottom: none;
	}

	.wallpaper-tile__hint {
		font-size: 0.66rem;
		color: var(--hl-muted, #8b949e);
	}

	.wallpaper-tile__label {
		padding: 0 0.45rem 0.4rem;
		font-size: 0.67rem;
		font-weight: 500;
		line-height: 1.25;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.wallpaper-upload {
		display: flex;
		justify-content: flex-end;
	}

	.wallpaper-error {
		margin: 0;
		padding: 0.5rem 1rem;
		font-size: 0.7rem;
		color: var(--hl-danger, #f87171);
	}
</style>
