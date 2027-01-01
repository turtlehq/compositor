<script lang="ts">
	import { Switch } from '../../ui/switch/index.js';
	import { Label } from '../../ui/label/index.js';
	import SettingsRow from './SettingsRow.svelte';

	let {
		id,
		label,
		description,
		checked = $bindable(false),
		disabled = false,
		onCheckedChange
	}: {
		id: string;
		label: string;
		description?: string;
		checked?: boolean;
		disabled?: boolean;
		onCheckedChange?: (checked: boolean) => void;
	} = $props();
</script>

<SettingsRow {label} {description} {disabled}>
	<div class="flex items-center justify-end gap-2">
		<Label for={id} class="sr-only">{label}</Label>
		<Switch {id} size="sm" bind:checked {disabled} {onCheckedChange} />
	</div>
</SettingsRow>
