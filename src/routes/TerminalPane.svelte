<script lang="ts">
	/**
	 * Terminal view body for HorizonLayout panes.
	 *
	 * The session lives in the module registry, not here: tab switches, pane
	 * drags, pin overlay, and popouts unmount/remount this component while the
	 * shell keeps running. Only `disposeTerminalSession(viewId)` (view closed)
	 * ends the PTY.
	 */
	import { getTerminalSession, type TerminalSnapshot } from './terminal/terminalSession.js';

	let {
		viewId,
		title = 'Terminal'
	}: {
		viewId: string;
		title?: string;
	} = $props();

	const session = $derived(getTerminalSession(viewId));
	let host = $state<HTMLDivElement | null>(null);
	let snapshot = $state<TerminalSnapshot>({
		status: 'connecting',
		message: 'Connecting to shell…',
		exitCode: null
	});

	$effect(() => {
		const el = host;
		if (!el) return;
		session.attach(el);
		return () => session.detach(el);
	});

	$effect(() => session.subscribe((next) => (snapshot = next)));

	const offline = $derived(snapshot.status === 'unavailable' || snapshot.status === 'exited');
</script>

<div
	class="terminal-pane"
	data-shortcut-context="terminal"
	role="group"
	aria-label={`${title} terminal`}
>
	<div class="terminal-pane__host" bind:this={host}></div>

	{#if offline}
		<div class="terminal-pane__status" role="status">
			<span class="terminal-pane__message">{snapshot.message}</span>
			<button type="button" class="terminal-pane__restart" onclick={() => session.restart()}>
				Restart shell
			</button>
		</div>
	{/if}
</div>

<style>
	.terminal-pane {
		position: relative;
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		background: var(--hl-layer-3);
		color: var(--hl-fg);
	}

	.terminal-pane__host {
		position: absolute;
		inset: 0;
		box-sizing: border-box;
		padding: 8px 8px 6px;
		overflow: hidden;
	}

	.terminal-pane__host :global(.xterm) {
		width: 100%;
		height: 100%;
	}

	.terminal-pane__host :global(.xterm-viewport) {
		background-color: transparent !important;
	}

	.terminal-pane__status {
		position: absolute;
		left: 50%;
		bottom: 14px;
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		gap: 10px;
		max-width: calc(100% - 24px);
		padding: 6px 8px 6px 12px;
		border: 1px solid var(--hl-frame);
		border-radius: var(--hl-radius);
		background: var(--hl-layer-2);
		color: var(--hl-fg);
		font-size: 0.72rem;
		line-height: 1.35;
		box-shadow: 0 6px 18px rgb(0 0 0 / 0.35);
	}

	.terminal-pane__message {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: color-mix(in srgb, var(--hl-fg) 82%, var(--hl-muted));
	}

	.terminal-pane__restart {
		flex-shrink: 0;
		height: 24px;
		padding: 0 8px;
		border: 1px solid var(--hl-frame);
		border-radius: var(--hl-radius);
		background: transparent;
		color: var(--hl-fg);
		font: inherit;
		cursor: pointer;
	}

	.terminal-pane__restart:hover {
		background: var(--hl-layer-3-hover, color-mix(in srgb, var(--hl-fg) 10%, transparent));
	}

	.terminal-pane__restart:focus-visible {
		outline: 2px solid var(--hl-local-accent);
		outline-offset: 1px;
	}
</style>
