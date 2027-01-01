<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		label,
		description,
		disabled = false,
		children
	}: {
		label: string;
		description?: string;
		disabled?: boolean;
		children: Snippet;
	} = $props();
</script>

<div
	class="settings-row"
	class:settings-row--disabled={disabled}
	aria-disabled={disabled ? 'true' : undefined}
>
	<div class="settings-row__copy">
		<div class="settings-row__label">{label}</div>
		{#if description}
			<p class="settings-row__desc">{description}</p>
		{/if}
	</div>
	<div class="settings-row__control">
		{@render children()}
	</div>
</div>

<style>
	.settings-row {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.7rem 0.9rem;
		border-bottom: 1px solid color-mix(in srgb, var(--hl-frame, #5a6570) 30%, transparent);
	}

	.settings-row:last-child {
		border-bottom: none;
	}

	@media (min-width: 520px) {
		.settings-row {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
			gap: 1.25rem;
			padding: 0.72rem 1rem;
		}
	}

	.settings-row--disabled {
		opacity: 0.5;
		pointer-events: none;
	}

	.settings-row__copy {
		min-width: 0;
		flex: 1;
	}

	.settings-row__label {
		font-size: 0.78rem;
		font-weight: 500;
	}

	.settings-row__desc {
		margin: 0.18rem 0 0;
		font-size: 0.69rem;
		line-height: 1.4;
		color: var(--hl-muted, #8b949e);
	}

	.settings-row__control {
		width: 100%;
		flex-shrink: 0;
	}

	@media (min-width: 520px) {
		.settings-row__control {
			width: min(13.5rem, 44%);
		}
	}
</style>
