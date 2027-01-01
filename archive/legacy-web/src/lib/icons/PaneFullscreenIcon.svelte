<script lang="ts">
	import Icon from './Icon.svelte';

	/**
	 * Pane fullscreen in the layout tree (tab strip stays visible). Frame-family
	 * glyph (corner brackets), deliberately distinct from the diagonal-arrow
	 * tab-fullscreen icon sitting next to it.
	 */
	let { expanded = false }: { expanded?: boolean } = $props();
</script>

<Icon name={expanded ? 'minimize' : 'scan'} size={12} strokeWidth={2} />
