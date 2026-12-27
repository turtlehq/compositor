<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from './ui/button/index.js';
	import { Kbd } from './ui/kbd/index.js';

	// Empty pane presenting pane-creation actions (Editor, Terminal, Note, Group).
	// Responsive across all container sizes with container queries.

	interface Action {
		id: string;
		label: string;
		key: string;
		onClick: () => void;
	}

	let {
		onOpenNote,
		onOpenGroup,
		onOpenTerminal,
		onOpenEditor
	}: {
		onOpenNote?: () => void;
		onOpenGroup?: () => void;
		onOpenTerminal?: () => void;
		onOpenEditor?: () => void;
	} = $props();

	let rootEl = $state<HTMLDivElement | null>(null);

	const actions = $derived(
		[
			onOpenEditor ? { id: 'editor', label: 'Editor', key: 'e', onClick: onOpenEditor } : null,
			onOpenTerminal
				? { id: 'terminal', label: 'Terminal', key: 't', onClick: onOpenTerminal }
				: null,
			onOpenNote ? { id: 'note', label: 'Note', key: 'n', onClick: onOpenNote } : null,
			onOpenGroup ? { id: 'group', label: 'Group', key: 'g', onClick: onOpenGroup } : null
		].filter((action): action is Action => Boolean(action))
	);

	function handleKeydown(event: KeyboardEvent) {
		if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
		const key = event.key.toLowerCase();
		const action = actions.find((entry) => entry.key === key);
		if (!action) return;
		event.preventDefault();
		event.stopPropagation();
		action.onClick();
	}

	onMount(() => {
		rootEl?.focus({ preventScroll: true });
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	bind:this={rootEl}
	class="empty-pane"
	tabindex="-1"
	role="region"
	aria-label="Empty pane actions"
	onkeydown={handleKeydown}
>
	<div class="empty-pane__content">
		<ul class="empty-pane__actions">
			{#each actions as action (action.id)}
				<li class="min-w-0">
					<Button
						variant="outline"
						size="sm"
						class="empty-pane__action h-auto w-full justify-start gap-2.5 px-2.5 py-1.5 text-[0.8125rem] font-normal"
						onclick={action.onClick}
					>
						<svg class="size-4 shrink-0 opacity-75" viewBox="0 0 24 24" aria-hidden="true">
							{#if action.id === 'editor'}
								<path d="m8 6-6 6 6 6M16 6l6 6-6 6" />
							{:else if action.id === 'terminal'}
								<rect x="3" y="4" width="18" height="16" rx="2" />
								<path d="m5 8 5 4-5 4M12 16h7" />
							{:else if action.id === 'note'}
								<path d="M14 3v4a1 1 0 0 0 1 1h4" />
								<path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2Z" />
								<path d="M9 13h6M9 17h4" />
							{:else if action.id === 'group'}
								<path d="m12 2 9 5-9 5-9-5 9-5Z" />
								<path d="m3 12 9 5 9-5M3 17l9 5 9-5" />
							{/if}
						</svg>
						<span class="min-w-0 flex-1 truncate text-left">{action.label}</span>
						<Kbd class="ml-auto">{action.key.toUpperCase()}</Kbd>
					</Button>
				</li>
			{/each}
		</ul>

		<p class="empty-pane__hint">
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<rect x="3" y="3" width="18" height="18" rx="2" />
				<path d="M9 3v18" />
			</svg>
			<span>Or open a file from the Explorer on the left.</span>
		</p>
	</div>
</div>

<style>
	.empty-pane {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
		overflow: auto;
		padding: 0.75rem;
		box-sizing: border-box;
		background: transparent;
		color: var(--hl-fg);
		container-type: inline-size;
		outline: none;
	}

	.empty-pane:focus-visible {
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--hl-local-accent) 45%, transparent);
	}

	.empty-pane__content {
		margin: auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		max-width: 16rem;
		box-sizing: border-box;
	}

	.empty-pane__actions {
		display: grid;
		grid-template-columns: 1fr;
		gap: 0.375rem;
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
		box-sizing: border-box;
	}

	.empty-pane :global(.empty-pane__action svg) {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.empty-pane__hint {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		text-align: center;
		gap: 0.375rem;
		margin: 0;
		font-size: 0.72rem;
		color: var(--hl-muted);
	}

	.empty-pane__hint svg {
		width: 0.8125rem;
		height: 0.8125rem;
		flex-shrink: 0;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* Compact mode when container width is very narrow (< 13rem / ~208px) */
	@container (max-width: 13rem) {
		.empty-pane {
			padding: 0.375rem;
		}

		.empty-pane__content {
			gap: 0.375rem;
		}

		.empty-pane :global(.empty-pane__action) {
			padding: 0.3125rem 0.4375rem;
			gap: 0.375rem;
			font-size: 0.75rem;
		}

		.empty-pane :global(.empty-pane__action kbd) {
			display: none;
		}

		.empty-pane__hint {
			display: none;
		}
	}
</style>
