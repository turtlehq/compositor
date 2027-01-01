<script lang="ts">
	import { Slider } from '../../ui/slider/index.js';
	import SettingsRow from './SettingsRow.svelte';

	let {
		label,
		description,
		value = $bindable(0),
		min,
		max,
		step,
		defaultValue,
		disabled = false,
		format
	}: {
		label: string;
		description?: string;
		value?: number;
		min: number;
		max: number;
		step: number;
		defaultValue?: number;
		disabled?: boolean;
		format?: (value: number) => string;
	} = $props();

	let editing = $state(false);
	let draft = $state('');
	const resolvedDefault = $derived(defaultValue ?? min);
	const display = $derived(format ? format(value) : String(value));

	function commitDraft() {
		const raw = Number(draft);
		if (Number.isFinite(raw)) {
			const clamped = Math.min(max, Math.max(min, raw));
			value = step ? Math.round(clamped / step) * step : clamped;
		}
		editing = false;
	}

	function resetToDefault() {
		value = resolvedDefault;
	}
</script>

<SettingsRow {label} {description} {disabled}>
	<div class="flex w-full flex-col gap-1.5">
		<div
			class="flex justify-end"
			role="group"
			ondblclick={resetToDefault}
			title="Double-click to reset"
		>
			{#if editing}
				<input
					class="h-4 w-14 rounded border border-[var(--hl-border-subtle)] bg-transparent px-1 text-right font-mono text-[0.65rem] tabular-nums text-[var(--hl-fg)] outline-none"
					type="number"
					{min}
					{max}
					{step}
					bind:value={draft}
					onblur={commitDraft}
					onkeydown={(event) => {
						if (event.key === 'Enter') commitDraft();
						if (event.key === 'Escape') editing = false;
					}}
				/>
			{:else}
				<button
					type="button"
					class="h-4 rounded bg-[var(--hl-layer-3-muted)] px-1.5 font-mono text-[0.65rem] tabular-nums text-[var(--hl-fg)] hover:bg-[var(--hl-layer-3-hover)]"
					aria-label="Edit value"
					onclick={() => {
						draft = String(value);
						editing = true;
					}}
				>
					{display}
				</button>
			{/if}
		</div>
		<div role="group" aria-label="Slider control" ondblclick={resetToDefault}>
			<Slider type="single" {min} {max} {step} bind:value {disabled} />
		</div>
	</div>
</SettingsRow>
