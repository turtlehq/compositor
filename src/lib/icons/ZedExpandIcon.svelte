<script lang="ts">
	/** Zed-style diagonal expand arrows (tab fullscreen — content fills pane). */
	let { expanded = false }: { expanded?: boolean } = $props();
</script>

<svg
	viewBox="0 0 24 24"
	width="12"
	height="12"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if expanded}
		<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7" />
	{:else}
		<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
	{/if}
</svg>
