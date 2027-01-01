<script lang="ts">
	import { ICON_CATALOG, type IconName } from './iconCatalog.js';

	let {
		name,
		size = 16,
		strokeWidth = 2,
		class: className,
		'aria-hidden': ariaHidden = true
	}: {
		name: IconName;
		size?: number | string;
		strokeWidth?: number | string;
		class?: string;
		'aria-hidden'?: boolean | 'true' | 'false';
	} = $props();

	const IconComponent = $derived(ICON_CATALOG[name]);
</script>

{#if IconComponent}
	<IconComponent class={className} {size} {strokeWidth} aria-hidden={ariaHidden} />
{/if}
