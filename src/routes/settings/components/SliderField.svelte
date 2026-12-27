<script lang="ts">
	import { Badge } from '../../ui/badge/index.js';
	import { Slider } from '../../ui/slider/index.js';
	import SettingsRow from './SettingsRow.svelte';

	let {
		label,
		description,
		value = $bindable(0),
		min,
		max,
		step,
		disabled = false,
		format
	}: {
		label: string;
		description?: string;
		value?: number;
		min: number;
		max: number;
		step: number;
		disabled?: boolean;
		format?: (value: number) => string;
	} = $props();

	const display = $derived(format ? format(value) : String(value));
</script>

<SettingsRow {label} {description} {disabled}>
	<div class="flex w-full flex-col gap-1.5">
		<div class="flex justify-end">
			<Badge variant="secondary" class="h-4 px-1.5 font-mono text-[0.65rem] tabular-nums">
				{display}
			</Badge>
		</div>
		<Slider type="single" {min} {max} {step} bind:value {disabled} />
	</div>
</SettingsRow>
