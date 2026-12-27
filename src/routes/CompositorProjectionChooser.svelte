<script lang="ts">
	import { onMount } from 'svelte';
	import { RadioGroup } from 'bits-ui';
	import { COMPOSITOR_MODE_CATALOG, type CompositorMode } from './compositorModes.js';
	import {
		defaultLayoutPresetForMode,
		LAYOUT_PRESET_CATALOG,
		type LayoutPresetId
	} from './compositor/layoutPresets.js';
	import {
		defaultFloatingPreset,
		FLOATING_PRESET_CATALOG,
		type FloatingPresetId
	} from './compositor/floatingPresets.js';
	import { Button } from './ui/button/index.js';
	import { Badge } from './ui/badge/index.js';

	let {
		onConfirm,
		onCancel
	}: {
		onConfirm: (mode: CompositorMode, preset?: LayoutPresetId | FloatingPresetId) => void;
		onCancel: () => void;
	} = $props();

	let rootEl = $state<HTMLDivElement | null>(null);
	let focusedId = $state<CompositorMode>('tiling');
	let focusedTilingPreset = $state<LayoutPresetId>(defaultLayoutPresetForMode('tiling'));
	let focusedFloatingPreset = $state<FloatingPresetId>(defaultFloatingPreset());

	const enabledModes = $derived(COMPOSITOR_MODE_CATALOG.filter((e) => e.enabled));
	const showTilingPresets = $derived(focusedId === 'tiling');
	const showFloatingPresets = $derived(focusedId === 'floating');

	function selectMode(id: CompositorMode) {
		const entry = COMPOSITOR_MODE_CATALOG.find((e) => e.id === id);
		// Re-picking the current mode must not reset its chosen preset.
		if (!entry?.enabled || id === focusedId) return;
		focusedId = id;
		if (id === 'tiling') {
			focusedTilingPreset = defaultLayoutPresetForMode('tiling');
		}
		if (id === 'floating') {
			focusedFloatingPreset = defaultFloatingPreset();
		}
	}

	const cardBase =
		'flex w-full flex-col items-start justify-start rounded-lg border bg-clip-padding px-3 py-2.5 text-left font-medium whitespace-normal transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50';

	function cardClass(selected: boolean, size: string) {
		const state = selected
			? 'border-transparent bg-secondary text-secondary-foreground ring-2 ring-primary'
			: 'border-border bg-background hover:bg-muted hover:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50';
		return `${cardBase} ${state} ${size}`;
	}

	function confirm() {
		const entry = COMPOSITOR_MODE_CATALOG.find((e) => e.id === focusedId);
		if (!entry?.enabled) return;
		if (focusedId === 'tiling') {
			onConfirm(focusedId, focusedTilingPreset);
			return;
		}
		if (focusedId === 'floating') {
			onConfirm(focusedId, focusedFloatingPreset);
			return;
		}
		onConfirm(focusedId);
	}

	function focusableInChooser(): HTMLElement[] {
		if (!rootEl) return [];
		return Array.from(
			rootEl.querySelectorAll<HTMLElement>(
				'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
			)
		).filter((el) => el.getAttribute('aria-disabled') !== 'true' && el.tabIndex >= 0);
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Tab') {
			const items = focusableInChooser();
			if (items.length === 0) return;
			const first = items[0]!;
			const last = items[items.length - 1]!;
			const active = document.activeElement as HTMLElement | null;
			if (event.shiftKey && (active === first || active === rootEl || !rootEl?.contains(active))) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && (active === last || !rootEl?.contains(active))) {
				event.preventDefault();
				first.focus();
			}
			return;
		}
		if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			onCancel();
			return;
		}
		if (event.key === 'Enter') {
			// Cancel / Continue keep their native Enter; cards and the root continue.
			const button = (event.target as HTMLElement).closest('button');
			if (button && button.getAttribute('role') !== 'radio') return;
			const entry = COMPOSITOR_MODE_CATALOG.find((e) => e.id === focusedId);
			if (entry?.enabled) {
				event.preventDefault();
				event.stopPropagation();
				confirm();
			}
		}
	}

	onMount(() => {
		rootEl?.focus({ preventScroll: true });
	});
</script>

<!-- Delegated Enter / Escape only; the cards and buttons inside are the interactive elements. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	bind:this={rootEl}
	class="projection-chooser"
	tabindex="-1"
	role="dialog"
	aria-modal="true"
	aria-labelledby="projection-chooser-title"
	aria-describedby="projection-chooser-desc"
	onkeydown={handleKeydown}
>
	<header class="projection-chooser__header">
		<h2 id="projection-chooser-title" class="text-[1.0625rem] font-semibold tracking-tight">
			Compositor projection
		</h2>
		<p id="projection-chooser-desc" class="text-[0.8125rem] leading-snug text-muted-foreground">
			Choose how windows are arranged on this desktop. You can add panes after you continue.
		</p>
	</header>

	<RadioGroup.Root
		bind:value={() => focusedId, (id) => selectMode(id as CompositorMode)}
		class="projection-chooser__grid"
		orientation="horizontal"
		aria-label="Compositor projections"
	>
		{#each COMPOSITOR_MODE_CATALOG as entry (entry.id)}
			<RadioGroup.Item
				value={entry.id}
				disabled={!entry.enabled}
				class={cardClass(focusedId === entry.id, 'min-h-30 gap-1')}
			>
				<span class="text-sm font-semibold">{entry.label}</span>
				{#if entry.reference}
					<span class="text-[0.6875rem] uppercase tracking-wide text-muted-foreground">
						{entry.reference}
					</span>
				{/if}
				<span class="flex-1 text-xs leading-snug text-muted-foreground">{entry.description}</span>
				{#if !entry.enabled}
					<Badge variant="secondary">Coming soon</Badge>
				{/if}
			</RadioGroup.Item>
		{/each}
	</RadioGroup.Root>

	{#if showTilingPresets}
		<section class="projection-chooser__presets" aria-label="Starting layout">
			<h3 class="projection-chooser__presets-title">Starting layout</h3>
			<RadioGroup.Root
				bind:value={() => focusedTilingPreset, (id) => (focusedTilingPreset = id as LayoutPresetId)}
				class="projection-chooser__preset-row"
				orientation="horizontal"
				aria-label="Layout presets"
			>
				{#each LAYOUT_PRESET_CATALOG as preset (preset.id)}
					<RadioGroup.Item
						value={preset.id}
						class={cardClass(focusedTilingPreset === preset.id, 'gap-0.5')}
					>
						<span class="text-[0.8125rem] font-semibold">{preset.label}</span>
						{#if preset.reference}
							<span class="text-[0.6875rem] uppercase tracking-wide text-muted-foreground">
								{preset.reference}
							</span>
						{/if}
						<span class="text-xs leading-snug text-muted-foreground">{preset.description}</span>
					</RadioGroup.Item>
				{/each}
			</RadioGroup.Root>
		</section>
	{/if}

	{#if showFloatingPresets}
		<section class="projection-chooser__presets" aria-label="Starting desktop">
			<h3 class="projection-chooser__presets-title">Starting desktop</h3>
			<RadioGroup.Root
				bind:value={
					() => focusedFloatingPreset, (id) => (focusedFloatingPreset = id as FloatingPresetId)
				}
				class="projection-chooser__preset-row"
				orientation="horizontal"
				aria-label="Floating presets"
			>
				{#each FLOATING_PRESET_CATALOG as preset (preset.id)}
					<RadioGroup.Item
						value={preset.id}
						class={cardClass(focusedFloatingPreset === preset.id, 'gap-0.5')}
					>
						<span class="text-[0.8125rem] font-semibold">{preset.label}</span>
						<span class="text-xs leading-snug text-muted-foreground">{preset.description}</span>
					</RadioGroup.Item>
				{/each}
			</RadioGroup.Root>
		</section>
	{/if}

	<footer class="projection-chooser__footer">
		<Button variant="outline" onclick={onCancel}>Cancel</Button>
		{#if enabledModes.length >= 1}
			<Button onclick={confirm}>Continue</Button>
		{/if}
	</footer>
</div>

<style>
	.projection-chooser {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
		overflow: auto;
		padding: 1.25rem;
		box-sizing: border-box;
		background: transparent;
		color: var(--hl-fg);
		outline: none;
		gap: 1.25rem;
	}

	.projection-chooser:focus-visible {
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--hl-local-accent) 45%, transparent);
	}

	.projection-chooser__header {
		text-align: center;
		max-width: 32rem;
	}

	/* :global — these classes land on bits-ui RadioGroup roots. */
	.projection-chooser :global(.projection-chooser__grid) {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11.5rem, 1fr));
		gap: 0.5rem;
		width: 100%;
		max-width: 42rem;
	}

	.projection-chooser__presets {
		width: min(42rem, 100%);
		margin-top: 0.25rem;
	}

	.projection-chooser__presets-title {
		margin: 0 0 0.5rem;
		font-size: 0.6875rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: color-mix(in srgb, var(--hl-fg) 55%, var(--hl-muted));
	}

	.projection-chooser :global(.projection-chooser__preset-row) {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		gap: 0.5rem;
	}

	.projection-chooser__footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
	}
</style>
