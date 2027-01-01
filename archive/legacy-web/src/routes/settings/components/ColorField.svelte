<script lang="ts">
	import { Input } from '../../ui/input/index.js';
	import SettingsRow from './SettingsRow.svelte';

	let {
		label,
		description,
		value = $bindable('#000000'),
		disabled = false
	}: {
		label: string;
		description?: string;
		value?: string;
		disabled?: boolean;
	} = $props();
</script>

<SettingsRow {label} {description} {disabled}>
	<Input type="color" bind:value {disabled} class="h-8 w-full p-0.5" />
</SettingsRow>
