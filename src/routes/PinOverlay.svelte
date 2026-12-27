<script lang="ts">
	import type { SvelteMap } from 'svelte/reactivity';
	import Icon from '$lib/icons/Icon.svelte';
	import type { Id, View } from '$lib/types.js';

	const DOCK_MIN_W = 260;
	const DOCK_MAX_W = 720;
	const DOCK_DEFAULT_W = 380;

	let {
		tabs,
		activeTab,
		open,
		chassis,
		dockWidth,
		views,
		onSelectTab,
		onUnpinTab,
		onCloseTab,
		onToggleChassis,
		onHide,
		onResizeDock
	}: {
		tabs: Id[];
		activeTab: Id | null;
		open: boolean;
		chassis: 'modal' | 'dock';
		dockWidth: number;
		views: SvelteMap<Id, View>;
		onSelectTab: (id: Id) => void;
		onUnpinTab: (id: Id) => void;
		onCloseTab: (id: Id) => void;
		onToggleChassis: () => void;
		onHide: () => void;
		onResizeDock: (width: number) => void;
	} = $props();

	let resizerEl = $state<HTMLElement | null>(null);
	let resizing = $state(false);

	const effectiveActiveTab = $derived(
		activeTab && tabs.includes(activeTab) ? activeTab : (tabs[0] ?? null)
	);

	function startDockResize(event: PointerEvent) {
		if (event.button !== 0 || !resizerEl) return;
		event.preventDefault();
		event.stopPropagation();
		const target = resizerEl;
		const pointerId = event.pointerId;
		target.setPointerCapture(pointerId);
		resizing = true;
		const startX = event.clientX;
		const startW = dockWidth;

		function onMove(ev: PointerEvent) {
			const next = Math.min(Math.max(Math.round(startW - (ev.clientX - startX)), DOCK_MIN_W), DOCK_MAX_W);
			if (next !== dockWidth) onResizeDock(next);
		}

		function onStop(ev: PointerEvent) {
			resizing = false;
			if (target.hasPointerCapture(ev.pointerId)) {
				target.releasePointerCapture(ev.pointerId);
			}
			target.removeEventListener('pointermove', onMove);
			target.removeEventListener('pointerup', onStop);
			target.removeEventListener('pointercancel', onStop);
		}

		target.addEventListener('pointermove', onMove);
		target.addEventListener('pointerup', onStop);
		target.addEventListener('pointercancel', onStop);
	}

	function handleResizeKey(event: KeyboardEvent) {
		const step = event.shiftKey ? 32 : 12;
		if (event.key === 'ArrowLeft') {
			event.preventDefault();
			onResizeDock(Math.min(DOCK_MAX_W, dockWidth + step));
		} else if (event.key === 'ArrowRight') {
			event.preventDefault();
			onResizeDock(Math.max(DOCK_MIN_W, dockWidth - step));
		} else if (event.key === 'Home') {
			event.preventDefault();
			onResizeDock(DOCK_MIN_W);
		} else if (event.key === 'End') {
			event.preventDefault();
			onResizeDock(DOCK_MAX_W);
		}
	}
</script>

<!-- Keep mounted inside one container so flipping modal <-> dock never unmounts views (ADR-0011). -->
{#if tabs.length > 0}
	<div
		class="pin-overlay"
		class:pin-overlay--modal={chassis === 'modal'}
		class:pin-overlay--dock={chassis === 'dock'}
		class:pin-overlay--open={open}
		hidden={!open}
		aria-hidden={open ? undefined : 'true'}
	>
		{#if chassis === 'modal' && open}
			<div class="pin-overlay__backdrop" role="presentation" onclick={onHide}></div>
		{/if}

		{#if chassis === 'dock' && open}
			<div class="pin-overlay__resizer" class:pin-overlay__resizer--active={resizing}>
				<span
					bind:this={resizerEl}
					class="pin-overlay__resizer-handle"
					role="slider"
					tabindex={0}
					aria-label="Resize pinned dock"
					aria-orientation="vertical"
					aria-valuemin={DOCK_MIN_W}
					aria-valuemax={DOCK_MAX_W}
					aria-valuenow={dockWidth}
					onpointerdown={startDockResize}
					ondblclick={() => onResizeDock(DOCK_DEFAULT_W)}
					onkeydown={handleResizeKey}
				></span>
			</div>
		{/if}

		<section
			class="pin-overlay__card"
			role={chassis === 'modal' ? 'dialog' : 'complementary'}
			tabindex="-1"
			aria-modal={chassis === 'modal' ? 'true' : undefined}
			aria-label="Pinned tabs overlay"
			style={chassis === 'dock' ? `width: ${dockWidth}px;` : undefined}
		>
			<header class="pin-overlay__header">
				<div class="pin-overlay__tabs" role="tablist" aria-label="Pinned tabs">
					{#each tabs as tabId (tabId)}
						{@const view = views.get(tabId)}
						{@const isActive = tabId === effectiveActiveTab}
						<div
							class="pin-overlay__tab"
							class:pin-overlay__tab--active={isActive}
							role="presentation"
						>
							<button
								type="button"
								role="tab"
								aria-selected={isActive}
								class="pin-overlay__tab-btn"
								onclick={() => onSelectTab(tabId)}
								onauxclick={(e) => {
									if (e.button === 1) {
										e.preventDefault();
										onCloseTab(tabId);
									}
								}}
							>
								{#if view?.icon}
									<span class="pin-overlay__tab-icon" aria-hidden="true">
										{@render view.icon()}
									</span>
								{:else}
									<span class="pin-overlay__tab-icon" aria-hidden="true">
										<Icon name="pin" size={12} strokeWidth={2} />
									</span>
								{/if}
								<span class="pin-overlay__tab-title">{view?.title ?? tabId}</span>
							</button>
							<button
								type="button"
								class="pin-overlay__tab-close"
								aria-label={view?.title ? `Close pinned tab: ${view.title}` : 'Close pinned tab'}
								title="Close tab"
								onclick={(e) => {
									e.stopPropagation();
									onCloseTab(tabId);
								}}
							>
								<Icon name="x" size={12} strokeWidth={2} />
							</button>
						</div>
					{/each}
				</div>

				<div class="pin-overlay__actions">
					{#if effectiveActiveTab}
						<button
							type="button"
							class="pin-overlay__action"
							title="Return tab to active workspace"
							aria-label="Unpin active tab"
							onclick={() => onUnpinTab(effectiveActiveTab)}
						>
							<Icon name="pin-off" size={12} strokeWidth={2} />
						</button>
					{/if}
					<button
						type="button"
						class="pin-overlay__action"
						title={chassis === 'modal' ? 'Dock to right (Alt+Shift+P)' : 'Float as modal (Alt+Shift+P)'}
						aria-label={chassis === 'modal' ? 'Dock pinned overlay' : 'Float pinned overlay as modal'}
						onclick={onToggleChassis}
					>
						<Icon
							name={chassis === 'modal' ? 'panel-right' : 'app-window'}
							size={12}
							strokeWidth={2}
						/>
					</button>
					<button
						type="button"
						class="pin-overlay__action"
						title="Hide overlay (Alt+/)"
						aria-label="Hide pinned overlay"
						onclick={onHide}
					>
						<Icon name="x" size={12} strokeWidth={2} />
					</button>
				</div>
			</header>

			<div class="pin-overlay__body">
				{#each tabs as tabId (tabId)}
					{@const view = views.get(tabId)}
					{@const isActive = tabId === effectiveActiveTab}
					<div
						class="pin-overlay__view"
						role="tabpanel"
						hidden={!isActive}
						aria-hidden={isActive ? undefined : 'true'}
					>
						{#if view}
							{@render view.snippet()}
						{/if}
					</div>
				{/each}
			</div>
		</section>
	</div>
{/if}

<style>
	.pin-overlay[hidden] {
		display: none;
	}

	.pin-overlay--modal {
		position: fixed;
		inset: 0;
		z-index: 900;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1.5rem;
	}

	.pin-overlay__backdrop {
		position: fixed;
		inset: 0;
		background: rgb(0 0 0 / 0.45);
	}

	.pin-overlay--dock {
		position: relative;
		display: flex;
		flex-shrink: 0;
		height: 100%;
		min-height: 0;
		z-index: 5;
	}

	.pin-overlay__card {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
		padding: var(--hl-pane-gap);
		gap: var(--hl-pane-gap);
		background: var(--hl-layer-2);
		border: 1px solid var(--hl-border-hover);
		border-radius: var(--hl-radius-layer-2);
		overflow: hidden;
		box-sizing: border-box;
	}

	.pin-overlay--modal .pin-overlay__card {
		width: min(54rem, calc(100vw - 3rem));
		height: min(34rem, calc(100vh - 5rem));
		box-shadow: 0 20px 60px rgb(0 0 0 / 0.55);
	}

	.pin-overlay--dock .pin-overlay__card {
		height: 100%;
		box-shadow: none;
	}

	.pin-overlay__resizer {
		position: relative;
		width: var(--hl-pane-gap);
		flex-shrink: 0;
		cursor: col-resize;
	}

	.pin-overlay__resizer-handle {
		position: absolute;
		inset: 0 -3px;
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: col-resize;
		touch-action: none;
		outline: none;
	}

	.pin-overlay__resizer-handle::before {
		content: '';
		width: 2px;
		height: calc(100% - 16px);
		border-radius: 100vmax;
		background: var(--hl-local-accent);
		opacity: 0;
		transition: opacity var(--hl-motion-dur-fast) ease;
	}

	.pin-overlay__resizer-handle:hover::before,
	.pin-overlay__resizer--active .pin-overlay__resizer-handle::before,
	.pin-overlay__resizer-handle:focus-visible::before {
		opacity: 1;
	}

	.pin-overlay__header {
		display: flex;
		align-items: center;
		gap: var(--hl-tab-gap);
		height: var(--hl-tab-h);
		min-height: var(--hl-tab-h);
		flex-shrink: 0;
	}

	.pin-overlay__tabs {
		display: flex;
		align-items: center;
		gap: var(--hl-tab-gap);
		flex: 1 1 auto;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;
	}

	.pin-overlay__tabs::-webkit-scrollbar {
		display: none;
	}

	.pin-overlay__tab {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		height: var(--hl-tab-h);
		padding: 0 4px 0 6px;
		border-radius: var(--hl-radius);
		border: 1px solid transparent;
		background: transparent;
		color: var(--hl-muted);
		flex-shrink: 0;
		transition:
			background var(--hl-motion-dur-fast) ease,
			color var(--hl-motion-dur-fast) ease;
	}

	.pin-overlay__tab:hover {
		background: var(--hl-layer-3-hover);
		color: var(--hl-fg);
	}

	.pin-overlay__tab--active {
		background: var(--hl-tab-active-bg);
		border-color: var(--hl-border-hover);
		color: var(--hl-fg);
	}

	.pin-overlay__tab-btn {
		appearance: none;
		border: none;
		background: transparent;
		color: inherit;
		font: inherit;
		font-size: 0.71rem;
		font-weight: 500;
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 0;
		height: 100%;
		cursor: pointer;
		white-space: nowrap;
	}

	.pin-overlay__tab-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 12px;
		height: 12px;
		flex-shrink: 0;
	}

	.pin-overlay__tab-icon :global(svg) {
		width: 12px;
		height: 12px;
		display: block;
	}

	.pin-overlay__tab-title {
		max-width: 12rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.pin-overlay__tab-close {
		appearance: none;
		border: none;
		background: transparent;
		color: var(--hl-muted);
		width: 16px;
		height: 16px;
		padding: 0;
		border-radius: var(--hl-radius);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		opacity: 0;
		transition:
			opacity var(--hl-motion-dur-fast) ease,
			color var(--hl-motion-dur-fast) ease,
			background var(--hl-motion-dur-fast) ease;
	}

	.pin-overlay__tab:hover .pin-overlay__tab-close,
	.pin-overlay__tab--active .pin-overlay__tab-close,
	.pin-overlay__tab-close:focus-visible {
		opacity: 1;
	}

	.pin-overlay__tab-close:hover {
		color: var(--hl-fg);
		background: color-mix(in srgb, var(--hl-fg) 10%, transparent);
	}

	.pin-overlay__actions {
		display: inline-flex;
		align-items: center;
		gap: var(--hl-tab-gap);
		flex-shrink: 0;
	}

	.pin-overlay__action {
		appearance: none;
		border: none;
		background: transparent;
		color: var(--hl-muted);
		width: var(--hl-tab-h);
		height: var(--hl-tab-h);
		padding: 0;
		border-radius: var(--hl-radius);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition:
			color var(--hl-motion-dur-fast) ease,
			background var(--hl-motion-dur-fast) ease;
	}

	.pin-overlay__action:hover {
		color: var(--hl-fg);
		background: var(--hl-layer-3-hover);
	}

	.pin-overlay__action:focus-visible {
		outline: 2px solid var(--hl-local-accent);
		outline-offset: -2px;
	}

	.pin-overlay__body {
		flex: 1 1 auto;
		min-width: 0;
		min-height: 0;
		border: 1px solid var(--hl-border-subtle);
		border-radius: var(--hl-radius);
		background: var(--hl-layer-3);
		overflow: hidden;
		display: flex;
		flex-direction: column;
	}

	.pin-overlay__view {
		flex: 1 1 auto;
		min-width: 0;
		min-height: 0;
		overflow: auto;
		display: flex;
		flex-direction: column;
	}

	.pin-overlay__view[hidden] {
		display: none;
	}
</style>

