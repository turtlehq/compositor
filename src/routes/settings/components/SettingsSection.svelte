<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		description,
		children
	}: {
		title: string;
		description?: string;
		children: Snippet;
	} = $props();
</script>

<section class="settings-section">
	<header class="settings-section__head">
		<h3 class="settings-section__title">{title}</h3>
		{#if description}
			<p class="settings-section__desc">{description}</p>
		{/if}
	</header>
	<div class="settings-section__body">
		{@render children()}
	</div>
</section>

<style>
	.settings-section {
		margin-bottom: 1.5rem;
	}

	.settings-section:last-child {
		margin-bottom: 0;
	}

	.settings-section__head {
		margin-bottom: 0.45rem;
	}

	.settings-section__title {
		margin: 0;
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.01em;
		color: var(--hl-fg, #e6e9ec);
	}

	.settings-section__desc {
		margin: 0.2rem 0 0;
		font-size: 0.7rem;
		line-height: 1.4;
		color: var(--hl-muted, #8b949e);
	}

	.settings-section__body {
		border: 1px solid color-mix(in srgb, var(--hl-frame, #5a6570) 45%, transparent);
		border-radius: 10px;
		overflow: hidden;
		background: color-mix(in srgb, var(--hl-fg, #e6e9ec) 3.5%, var(--hl-panel, #2f353b));
	}
</style>
