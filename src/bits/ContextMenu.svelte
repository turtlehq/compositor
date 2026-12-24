<script>
	import DropdownMenu from './DropdownMenu.svelte';

	let {
		items = [],
		onSelect = undefined,
		children = undefined,
		class: className = ''
	} = $props();

	let open = $state(false);
	let virtualAnchor = $state({ x: 0, y: 0, width: 0, height: 0 });

	function handleContextMenu(ev) {
		ev.preventDefault();
		virtualAnchor = {
			x: ev.clientX ?? 0,
			y: ev.clientY ?? 0,
			width: 0,
			height: 0
		};
		open = true;
	}
</script>

<box class={className} oncontextmenu={handleContextMenu}>
	{#if children}
		{@render children()}
	{/if}
</box>

<DropdownMenu
	bind:open
	anchor={virtualAnchor}
	{items}
	side="bottom"
	align="start"
	sideOffset={2}
	{onSelect}
/>
