<script lang="ts">
	import type { Workspace, WorkspaceBarStyle, WorkspaceDotShape } from './demoState.svelte.ts';
	import { isWorkspaceProjectionPending } from './demoState.svelte.ts';
	import Icon from '$lib/icons/Icon.svelte';
	import WorkspaceIcon from './WorkspaceIcon.svelte';
	import {
		cycleWorkspaceIconId,
		resolveWorkspaceIconId,
		type WorkspaceIconId
	} from './workspaceIcons.js';

	// The workspace (desktop) strip. Owned by the app layer, not the library —
	// see docs/adr/0001-workspaces-above-layout-engine.md. Renders one tab per
	// workspace; click selects, double-click renames, drag reorders, + adds.

	let {
		barStyle = 'tabs',
		workspaces,
		activeIndex,
		onSelect,
		onAdd,
		onClose,
		onRename,
		onReorder,
		onSetIcon,
		onOpenDesktopSettings,
		dotInactiveColor = '#ffffff',
		dotActiveColor = '#ffffff',
		dotInactiveOpacity = 0.45,
		dotActiveOpacity = 1,
		dotShape = 'square',
		dotSize = 7,
		dotActiveWidth = 18,
		dotGap = 8,
		dotsHoverActions = false,
		dotsAutoHide = false
	}: {
		barStyle?: WorkspaceBarStyle;
		workspaces: Workspace[];
		activeIndex: number;
		onSelect: (index: number) => void;
		onAdd: () => void;
		onClose: (index: number) => void;
		onRename: (index: number, name: string) => void;
		onReorder: (from: number, to: number) => void;
		onSetIcon?: (index: number, icon: WorkspaceIconId) => void;
		onOpenDesktopSettings?: () => void;
		dotInactiveColor?: string;
		dotActiveColor?: string;
		dotInactiveOpacity?: number;
		dotActiveOpacity?: number;
		dotShape?: WorkspaceDotShape;
		dotSize?: number;
		dotActiveWidth?: number;
		dotGap?: number;
		dotsHoverActions?: boolean;
		dotsAutoHide?: boolean;
	} = $props();

	const isDots = $derived(barStyle === 'dots');
	const dotRadius = $derived(dotShape === 'round' ? '999px' : '0px');

	let editingIndex = $state<number | null>(null);
	let editingActiveName = $state(false);
	let draftName = $state('');
	let dragFrom = $state<number | null>(null);
	let dragOver = $state<number | null>(null);
	let stripHovered = $state(false);
	let burstDotsVisible = $state(false);
	let burstTimer: ReturnType<typeof setTimeout> | undefined;

	const activeWorkspace = $derived(workspaces[activeIndex]);
	const dotsRevealed = $derived(
		!dotsAutoHide ||
			stripHovered ||
			burstDotsVisible ||
			editingActiveName ||
			editingIndex !== null ||
			dragFrom !== null
	);

	function bumpDotsReveal() {
		if (!dotsAutoHide || !isDots) return;
		burstDotsVisible = true;
		clearTimeout(burstTimer);
		burstTimer = setTimeout(() => {
			burstDotsVisible = false;
		}, 3200);
	}

	$effect(() => {
		if (!dotsAutoHide || !isDots) return;
		activeIndex;
		workspaces.length;
		workspaces.map((ws) => ws.id).join('\0');
		bumpDotsReveal();
	});

	function tabTitle(ws: Workspace): string {
		const pendingHint = isWorkspaceProjectionPending(ws)
			? ': setup, choose compositor projection'
			: '';
		if (isDots) {
			return `${ws.name}${pendingHint}. Click to select, middle-click to close, drag to reorder`;
		}
		return `${ws.name}${pendingHint}. Double-click to rename, drag to reorder${onSetIcon ? ', Alt+click or Alt+Enter to change icon' : ''}`;
	}

	function beginRename(index: number) {
		editingActiveName = false;
		editingIndex = index;
		draftName = workspaces[index]?.name ?? '';
	}

	function beginActiveNameEdit() {
		editingIndex = null;
		editingActiveName = true;
		draftName = workspaces[activeIndex]?.name ?? '';
	}

	function commitRename() {
		if (editingIndex === null) return;
		const name = draftName.trim();
		if (name) onRename(editingIndex, name);
		editingIndex = null;
	}

	function commitActiveName() {
		if (!editingActiveName) return;
		const name = draftName.trim();
		if (name) onRename(activeIndex, name);
		editingActiveName = false;
	}

	function selectWorkspace(index: number) {
		bumpDotsReveal();
		onSelect(index);
		if (editingActiveName && index !== activeIndex) {
			editingActiveName = false;
		}
	}

	function handleAdd() {
		bumpDotsReveal();
		onAdd();
	}

	function focusSelect(node: HTMLInputElement) {
		node.focus();
		node.select();
	}

	function onDragStart(index: number, event: DragEvent) {
		dragFrom = index;
		if (event.dataTransfer) {
			event.dataTransfer.effectAllowed = 'move';
			event.dataTransfer.setData('text/plain', String(index));
		}
	}

	function onDragOver(index: number, event: DragEvent) {
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
		dragOver = index;
	}

	function onDrop(index: number, event: DragEvent) {
		event.preventDefault();
		const raw = event.dataTransfer?.getData('text/plain');
		const from = dragFrom ?? (raw ? Number(raw) : NaN);
		if (Number.isInteger(from) && from !== index) {
			bumpDotsReveal();
			onReorder(from, index);
		}
		dragFrom = null;
		dragOver = null;
	}

	function onDragEnd() {
		dragFrom = null;
		dragOver = null;
	}

	function cycleIcon(index: number, event: MouseEvent) {
		if (!onSetIcon) return;
		event.preventDefault();
		event.stopPropagation();
		const ws = workspaces[index];
		if (!ws) return;
		const current = resolveWorkspaceIconId(ws);
		onSetIcon(index, cycleWorkspaceIconId(current));
	}

	function closeDotWorkspace(index: number, event: MouseEvent) {
		if (workspaces.length <= 1) return;
		event.preventDefault();
		event.stopPropagation();
		if (editingActiveName && index === activeIndex) editingActiveName = false;
		bumpDotsReveal();
		onClose(index);
	}

	function closeActiveWorkspace() {
		if (workspaces.length <= 1) return;
		editingActiveName = false;
		bumpDotsReveal();
		onClose(activeIndex);
	}

	function handleTablistKeydown(event: KeyboardEvent) {
		if (editingIndex !== null || editingActiveName) return;
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		if (workspaces.length <= 1) return;
		let next: number | null = null;
		if (event.key === 'ArrowRight') {
			next = (activeIndex + 1) % workspaces.length;
		} else if (event.key === 'ArrowLeft') {
			next = (activeIndex - 1 + workspaces.length) % workspaces.length;
		} else if (event.key === 'Home') {
			next = 0;
		} else if (event.key === 'End') {
			next = workspaces.length - 1;
		}
		if (next === null) return;
		event.preventDefault();
		event.stopPropagation();
		selectWorkspace(next);
		const list = event.currentTarget as HTMLElement | null;
		const tabs = list?.querySelectorAll<HTMLElement>('[role="tab"]');
		tabs?.[next]?.focus({ preventScroll: true });
	}

	function handleWorkspaceTabKeydown(index: number, event: KeyboardEvent) {
		if (editingIndex !== null) return;
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			if (isDots) selectWorkspace(index);
			else onSelect(index);
			return;
		}
		if ((event.key === 'Delete' || event.key === 'Backspace') && workspaces.length > 1) {
			event.preventDefault();
			event.stopPropagation();
			if (editingActiveName && index === activeIndex) editingActiveName = false;
			bumpDotsReveal();
			onClose(index);
			return;
		}
		if (event.altKey && event.key === 'Enter' && onSetIcon && !isDots) {
			event.preventDefault();
			event.stopPropagation();
			const ws = workspaces[index];
			if (!ws) return;
			onSetIcon(index, cycleWorkspaceIconId(resolveWorkspaceIconId(ws)));
		}
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="ws-bar"
	class:ws-bar--dots={isDots}
	class:ws-bar--hover-actions={isDots}
	class:ws-bar--dots-autohide={isDots && dotsAutoHide}
	class:ws-bar--dots-revealed={dotsRevealed}
	class:ws-bar--strip-hover={stripHovered}
	style:--ws-dot-inactive-color={dotInactiveColor}
	style:--ws-dot-active-color={dotActiveColor}
	style:--ws-dot-inactive-opacity={dotInactiveOpacity}
	style:--ws-dot-active-opacity={dotActiveOpacity}
	style:--ws-dot-size="{dotSize}px"
	style:--ws-dot-active-width="{dotActiveWidth}px"
	style:--ws-dot-gap="{dotGap}px"
	style:--ws-dot-radius={dotRadius}
	onmouseenter={() => {
		stripHovered = true;
		bumpDotsReveal();
	}}
	onmouseleave={() => {
		stripHovered = false;
	}}
>
	<div class="ws-bar__cluster">
		{#if isDots}
			<div class="ws-bar__active-name-wrap">
				{#if editingActiveName}
					<input
						class="ws-bar__active-name-input"
						aria-label="Workspace name"
						use:focusSelect
						bind:value={draftName}
						onblur={commitActiveName}
						onkeydown={(event) => {
							if (event.key === 'Enter') {
								event.preventDefault();
								commitActiveName();
							} else if (event.key === 'Escape') {
								event.preventDefault();
								editingActiveName = false;
							}
						}}
					/>
				{:else}
					<button
						type="button"
						class="ws-bar__active-name"
						title="Click to rename workspace"
						onclick={beginActiveNameEdit}
					>
						{activeWorkspace?.name ?? 'Workspace'}
					</button>
				{/if}
				{#if onOpenDesktopSettings && activeWorkspace && !editingActiveName && !isWorkspaceProjectionPending(activeWorkspace)}
					<button
						type="button"
						class="ws-bar__icon-btn ws-bar__hover-action"
						aria-label={`Desktop settings for ${activeWorkspace?.name ?? 'workspace'}`}
						title="Desktop settings"
						onclick={(event) => {
							event.stopPropagation();
							bumpDotsReveal();
							onOpenDesktopSettings();
						}}
					>
						<Icon name="settings-2" size={12} strokeWidth={2} />
					</button>
				{/if}
				{#if workspaces.length > 1 && !editingActiveName}
					<button
						type="button"
						class="ws-bar__icon-btn"
						class:ws-bar__hover-action={dotsHoverActions}
						aria-label={`Close ${activeWorkspace?.name ?? 'workspace'}`}
						title="Close workspace"
						onclick={closeActiveWorkspace}
					>
						<Icon name="x" size={12} strokeWidth={2} />
					</button>
				{/if}
			</div>
		{/if}
		<div class="ws-bar__tabs" class:ws-bar__dots-strip={isDots}>
			<div
				class="horizon-layout-tabgroup__tabs"
				class:ws-bar__dots-row={isDots}
				role="tablist"
				aria-label="Workspaces"
				tabindex={-1}
				onkeydown={handleTablistKeydown}
			>
				{#each workspaces as ws, index (ws.id)}
					{@const isActive = index === activeIndex}
					{@const isFirst = index === 0}
					{@const isPrevActive = index > 0 && activeIndex === index - 1}
					{#if isDots}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div
							id="ws-tab-{ws.id}"
							role="tab"
							class="ws-dot-tab{isActive ? ' ws-dot-tab--active' : ''}{dragOver === index &&
							dragFrom !== index
								? ' ws-tab--dragover'
								: ''}"
							aria-selected={isActive}
							aria-controls="ws-panel-{ws.id}"
							tabindex={isActive ? 0 : -1}
							title={tabTitle(ws)}
							draggable={true}
							ondragstart={(event) => onDragStart(index, event)}
							ondragover={(event) => onDragOver(index, event)}
							ondrop={(event) => onDrop(index, event)}
							ondragend={onDragEnd}
							onauxclick={(event) => {
								if (event.button === 1) closeDotWorkspace(index, event);
							}}
							onclick={() => selectWorkspace(index)}
							ondblclick={(event) => {
								event.stopPropagation();
								selectWorkspace(index);
								beginActiveNameEdit();
							}}
							onkeydown={(event) => handleWorkspaceTabKeydown(index, event)}
						>
							<span class="ws-dot" aria-hidden="true"></span>
							<span class="visually-hidden">{ws.name}</span>
						</div>
					{:else}
						<!-- svelte-ignore a11y_click_events_have_key_events -->
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div
							class="horizon-layout-tabgroup__tab{isActive
								? ' horizon-layout-tabgroup__tab--active'
								: ''}{dragOver === index && dragFrom !== index ? ' ws-tab--dragover' : ''}"
							role="presentation"
							data-tab-inactive={!isActive ? '' : undefined}
							data-hl-tab-first={isFirst ? '' : undefined}
							data-hl-prev-active={isPrevActive ? '' : undefined}
							title={tabTitle(ws)}
							draggable={editingIndex !== index}
							ondragstart={(event) => onDragStart(index, event)}
							ondragover={(event) => onDragOver(index, event)}
							ondrop={(event) => onDrop(index, event)}
							ondragend={onDragEnd}
							onclick={() => onSelect(index)}
							ondblclick={() => beginRename(index)}
						>
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<div
								id="ws-tab-{ws.id}"
								role="tab"
								class="horizon-layout-tabgroup__tab-hit"
								aria-selected={isActive}
								aria-controls="ws-panel-{ws.id}"
								tabindex={isActive ? 0 : -1}
								onclick={(event) => {
									event.stopPropagation();
									onSelect(index);
								}}
								ondblclick={(event) => {
									event.stopPropagation();
									beginRename(index);
								}}
								onkeydown={(event) => handleWorkspaceTabKeydown(index, event)}
							>
								{#if editingIndex === index}
									<input
										class="horizon-layout-tabgroup__tab-rename"
										aria-label="Workspace name"
										use:focusSelect
										bind:value={draftName}
										onclick={(event) => event.stopPropagation()}
										ondblclick={(event) => event.stopPropagation()}
										onblur={commitRename}
										onkeydown={(event) => {
											event.stopPropagation();
											if (event.key === 'Enter') {
												event.preventDefault();
												commitRename();
											} else if (event.key === 'Escape') {
												event.preventDefault();
												editingIndex = null;
											}
										}}
									/>
								{:else}
									<!-- Keyboard path is Alt+Enter on the tab. -->
									<!-- svelte-ignore a11y_no_static_element_interactions -->
									<!-- svelte-ignore a11y_click_events_have_key_events -->
									<span
										class="ws-tab__icon-hit"
										title={onSetIcon ? 'Change workspace icon (Alt+click or Alt+Enter)' : undefined}
										onclick={(event) => {
											if (event.altKey) cycleIcon(index, event);
										}}
									>
										<WorkspaceIcon icon={resolveWorkspaceIconId(ws)} />
									</span>
									<span class="horizon-layout-tabgroup__tab-title">{ws.name}</span>
									{#if isWorkspaceProjectionPending(ws)}
										<span class="ws-tab__setup-badge" title="Choose compositor projection"
											>Setup</span
										>
									{/if}
								{/if}
							</div>
							{#if workspaces.length > 1 && editingIndex !== index}
								<button
									type="button"
									class="horizon-layout-tabgroup__tab-close"
									aria-label={`Close ${ws.name}`}
									title={`Close ${ws.name}`}
									onclick={(event) => {
										event.stopPropagation();
										onClose(index);
									}}
									ondblclick={(event) => event.stopPropagation()}
								>
									<Icon name="x" size={12} strokeWidth={2} />
								</button>
							{/if}
						</div>
					{/if}
				{/each}
			</div>
		</div>
		<button
			type="button"
			class="horizon-layout-tabgroup__tab-add"
			class:ws-bar__add--dots={isDots}
			class:ws-bar__hover-action={isDots && dotsHoverActions}
			aria-label="New workspace"
			title="New workspace"
			onclick={handleAdd}
		>
			<Icon name="plus" class="horizon-layout-tabgroup__tab-add-icon" size={12} strokeWidth={2} />
		</button>
	</div>
	<div class="ws-bar__fill" aria-hidden="true"></div>
</div>

<style>
	.ws-bar {
		display: flex;
		align-items: center;
		gap: 0;
		flex: 1 1 0;
		min-width: 0;
		width: 100%;
		--hl-tab-bar-bg: var(--hl-layer-1);
	}

	/* Tabs + add hug the left; fill keeps the black strip full width. */
	.ws-bar__cluster {
		display: flex;
		align-items: center;
		gap: var(--hl-tab-gap, 4px);
		flex: 0 1 auto;
		min-width: 0;
		max-width: 100%;
	}

	.ws-bar--dots {
		--ws-bar-inline-gap: 6px;
	}

	.ws-bar--dots .ws-bar__cluster {
		align-items: center;
		flex: 0 0 auto;
		gap: var(--ws-bar-inline-gap, 6px);
		transition: gap var(--hl-motion-dur-fast, 80ms) var(--hl-motion-ease, ease);
	}

	.ws-bar--dots.ws-bar--strip-hover .ws-bar__cluster,
	.ws-bar--dots .ws-bar__cluster:focus-within {
		flex: 1 1 auto;
	}

	.ws-bar--dots:not(.ws-bar--strip-hover) .ws-bar__cluster:not(:focus-within) {
		gap: 2px;
	}

	.ws-bar--dots .ws-bar__dots-strip {
		flex: 0 0 auto;
	}

	.ws-bar__active-name-wrap {
		display: flex;
		align-items: center;
		gap: var(--ws-bar-inline-gap, 6px);
		flex: 0 1 auto;
		min-width: 0;
		max-width: 12rem;
	}

	.ws-bar__icon-btn {
		appearance: none;
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.125rem;
		height: 1.125rem;
		margin: 0;
		padding: 0;
		border: none;
		border-radius: 2px;
		background: transparent;
		color: color-mix(in srgb, var(--hl-fg, #e6e9ec) 55%, transparent);
		cursor: pointer;
		opacity: 0.72;
		transition:
			opacity var(--hl-motion-dur-fast, 80ms) var(--hl-motion-ease, ease),
			color var(--hl-motion-dur-fast, 80ms) var(--hl-motion-ease, ease);
	}

	.ws-bar__icon-btn:hover {
		opacity: 1;
		color: var(--hl-fg, #e6e9ec);
	}

	.ws-bar__icon-btn:focus-visible {
		outline: 2px solid var(--hl-local-accent, var(--hl-accent, #3db8ff));
		outline-offset: 1px;
	}

	.ws-bar__icon-btn :global(svg) {
		display: block;
	}

	.ws-bar__active-name {
		appearance: none;
		display: block;
		flex: 1 1 auto;
		min-width: 0;
		width: auto;
		margin: 0;
		padding: 0;
		border: none;
		background: transparent;
		color: var(--hl-fg, #e6e9ec);
		font: inherit;
		font-size: 0.74rem;
		font-weight: 500;
		letter-spacing: 0.01em;
		text-align: left;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		cursor: text;
		border-radius: 2px;
	}

	.ws-bar__active-name:hover {
		color: color-mix(in srgb, var(--hl-fg, #e6e9ec) 92%, var(--hl-local-accent, var(--hl-accent)));
	}

	.ws-bar__active-name:focus-visible {
		outline: 2px solid var(--hl-local-accent, var(--hl-accent, #3db8ff));
		outline-offset: 1px;
	}

	.ws-bar__active-name-input {
		display: block;
		width: 100%;
		min-width: 5rem;
		margin: 0;
		padding: 1px 4px;
		border: 1px solid var(--hl-frame, #5a6570);
		border-radius: 3px;
		background: var(--hl-panel, #2f353b);
		color: var(--hl-fg, #e6e9ec);
		font: inherit;
		font-size: 0.74rem;
		font-weight: 500;
		box-sizing: border-box;
	}

	.ws-bar__tabs {
		flex: 0 1 auto;
		min-width: 0;
		max-width: 100%;
		display: flex;
		align-items: center;
	}

	.ws-bar--dots .ws-bar__tabs {
		align-items: center;
	}

	.ws-bar__fill {
		flex: 1 1 auto;
		min-width: 0;
		align-self: stretch;
	}

	/* Workspace strip keeps the theme accent top bar inside rounded tab cards. */
	.ws-bar :global(.horizon-layout-tabgroup__tab--active) {
		z-index: 0;
		border-color: color-mix(in srgb, var(--hl-theme-accent) 40%, var(--hl-frame));
	}

	.ws-bar :global(.horizon-layout-tabgroup__tab--active::before) {
		display: block;
		height: 2px;
		background: var(--hl-theme-accent);
	}

	.ws-bar :global(.horizon-layout-tabgroup__tabs) {
		flex: 0 1 auto;
		min-width: 0;
		max-width: 100%;
		overflow-x: auto;
		overflow-y: hidden;
		scrollbar-width: none;
	}

	.ws-bar :global(.horizon-layout-tabgroup__tabs::-webkit-scrollbar) {
		display: none;
	}

	.ws-bar :global(.horizon-layout-tabgroup__tab) {
		max-width: 160px;
	}

	.ws-bar:not(.ws-bar--dots) :global(.horizon-layout-tabgroup__tab-add) {
		width: var(--hl-tab-h, 28px);
		height: var(--hl-tab-h, 28px);
		border: 1px solid var(--hl-border-subtle);
		border-radius: var(--hl-radius);
		background: var(--hl-layer-3-muted);
	}

	.ws-bar:not(.ws-bar--dots) :global(.horizon-layout-tabgroup__tab-add:hover) {
		border-color: var(--hl-border-hover);
		background: var(--hl-layer-3-hover) !important;
	}

	.ws-bar :global(.horizon-layout-tabgroup__tab-icon svg) {
		width: 12px;
		height: 12px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.ws-tab__icon-hit {
		display: inline-flex;
		flex-shrink: 0;
	}

	.ws-tab__setup-badge {
		flex-shrink: 0;
		margin-left: 0.25rem;
		padding: 0 0.25rem;
		font-size: 0.625rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.03em;
		line-height: 1.4;
		border-radius: 2px;
		color: color-mix(in srgb, var(--hl-fg) 75%, var(--hl-muted));
		background: color-mix(in srgb, var(--hl-panel) 70%, var(--hl-bg));
		border: 1px solid color-mix(in srgb, var(--hl-frame) 65%, transparent);
	}

	:global(.ws-tab--dragover) {
		outline: 1px solid var(--hl-fg);
		outline-offset: -1px;
	}

	/* ── Dots mode ── */

	.ws-bar__dots-row {
		display: flex;
		align-items: center;
		gap: max(0px, calc(var(--ws-dot-gap, 8px) - 6px));
		padding: 0;
		min-height: var(--hl-tab-h, 28px);
	}

	.ws-dot-tab {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 24px;
		min-height: 24px;
		padding: 6px 4px;
		border: none;
		background: transparent;
		cursor: pointer;
		border-radius: 3px;
		color: var(--ws-dot-inactive-color, #ffffff);
		opacity: var(--ws-dot-inactive-opacity, 0.45);
		transition:
			opacity var(--hl-motion-dur, 120ms) var(--hl-motion-ease, ease),
			color var(--hl-motion-dur, 120ms) var(--hl-motion-ease, ease);
	}

	.ws-dot-tab:focus-visible {
		outline: 2px solid var(--hl-local-accent, var(--hl-accent, #3db8ff));
		outline-offset: 2px;
	}

	.ws-dot {
		display: block;
		width: var(--ws-dot-size, 7px);
		height: var(--ws-dot-size, 7px);
		border-radius: var(--ws-dot-radius, 0);
		background: currentColor;
		transition:
			width var(--hl-motion-dur, 120ms) var(--hl-motion-ease, ease),
			height var(--hl-motion-dur, 120ms) var(--hl-motion-ease, ease);
	}

	.ws-dot-tab--active {
		color: var(--ws-dot-active-color, #ffffff);
		opacity: var(--ws-dot-active-opacity, 1);
	}

	.ws-dot-tab--active .ws-dot {
		width: var(--ws-dot-active-width, 18px);
		height: var(--ws-dot-size, 7px);
	}

	.ws-bar--dots :global(.horizon-layout-tabgroup__tab-add.ws-bar__add--dots) {
		align-self: center;
		margin: 0;
		width: var(--hl-tab-h, 28px);
		height: var(--hl-tab-h, 28px);
		border: none;
		border-left: none;
		opacity: 0.65;
	}

	.ws-bar--dots :global(.horizon-layout-tabgroup__tab-add.ws-bar__add--dots:hover) {
		opacity: 1;
	}

	.ws-bar--hover-actions .ws-bar__hover-action {
		transition:
			opacity var(--hl-motion-dur-fast, 80ms) var(--hl-motion-ease, ease),
			transform var(--hl-motion-dur-fast, 80ms) var(--hl-motion-ease, ease);
	}

	.ws-bar--hover-actions .ws-bar__cluster:not(:hover):not(:focus-within) .ws-bar__hover-action {
		opacity: 0;
		pointer-events: none;
		transform: scale(0.85);
		width: 0;
		min-width: 0;
		max-width: 0;
		overflow: hidden;
		margin: 0;
		padding: 0;
	}

	.ws-bar--dots-autohide .ws-bar__dots-strip {
		flex: 0 1 auto;
		min-width: 0;
		max-width: 24rem;
		transition:
			opacity 0.65s var(--hl-motion-ease, ease),
			max-width 0.55s var(--hl-motion-ease, ease);
	}

	.ws-bar--dots-autohide:not(.ws-bar--dots-revealed) .ws-bar__dots-strip {
		opacity: 0;
		max-width: 0;
		overflow: hidden;
		pointer-events: none;
		flex: 0 0 auto;
	}

	.ws-bar--dots-autohide:not(.ws-bar--dots-revealed)
		.ws-bar__cluster:focus-within
		.ws-bar__dots-strip {
		opacity: 1;
		max-width: 24rem;
		pointer-events: auto;
	}

	:global([data-motion='none']) .ws-bar--dots-autohide .ws-bar__dots-strip,
	:global([data-motion='reduced']) .ws-bar--dots-autohide .ws-bar__dots-strip {
		transition-duration: 0.01ms;
	}

	:global([data-motion='none']) .ws-bar--hover-actions .ws-bar__hover-action,
	:global([data-motion='reduced']) .ws-bar--hover-actions .ws-bar__hover-action {
		transition-duration: 0.01ms;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
