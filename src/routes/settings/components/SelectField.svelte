<script lang="ts">
	import * as Select from '../../ui/select/index.js';
	import SettingsRow from './SettingsRow.svelte';

	type Option = { value: string; label: string };

	let {
		label,
		description,
		value = $bindable(''),
		options,
		disabled = false,
		onValueChange
	}: {
		label: string;
		description?: string;
		value?: string;
		options: Option[];
		disabled?: boolean;
		onValueChange?: (value: string) => void;
	} = $props();

	const display = $derived(options.find((opt) => opt.value === value)?.label ?? value);
</script>

<SettingsRow {label} {description} {disabled}>
	<Select.Root type="single" bind:value {disabled} onValueChange={onValueChange}>
		<Select.Trigger class="w-full text-xs" {disabled}>{display}</Select.Trigger>
		<Select.Content>
			{#each options as opt (opt.value)}
				<Select.Item value={opt.value}>{opt.label}</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
</SettingsRow>
