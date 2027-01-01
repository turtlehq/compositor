<script lang="ts">
	import LayoutNode from '$lib/LayoutNode.svelte';
	import PaneActionsMenu from './PaneActionsMenu.svelte';
	import ZedExpandIcon from '$lib/icons/ZedExpandIcon.svelte';
	import type { Id, LayoutConfig, NodeConfig, TabGroupConfig, View } from '$lib/types.js';
	import type { DropTarget } from '$lib/internal-types.js';
	import { isMaximizedForView } from '$lib/operations.js';
	import { clamp01, type NormalizedRect } from './compositor/floatingTypes.js';
	import type { FloatingFrameState } from './floatingWorkspace.js';
	import { SvelteMap } from 'svelte/reactivity';
	type PaneDirection = 'left' | 'right' | 'up' | 'down';

	type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

	let {
		frame,
		focused = false,
		dimmed = false,
		views,
		groupLayouts,
		surface = 'ide',
		cardContentInset = false,
		insetHierarchy = false,
		keepAlive = false,
		tabCycleButtons = false,
		hideTabBar = false,
		disableDragAndDrop = true,
		disableResizeSplits = false,
		minWidthRatio = 0.12,
		minHeightRatio = 0.1,
		maxDepth = 8,
		singleTabFullWidth = false,
		collapseInactiveTabs = false,
		onFocus,
		onMove,
		onToggleHostMaximize,
		onSplitPane,
		onToggleTabMaximize,
		onTogglePaneMaximize,
		onCloseTab,
		onAddTab,
		onRenameTab,
		onActivateTab
	}: {
		frame: FloatingFrameState;
		focused?: boolean;
		dimmed?: boolean;
		views: SvelteMap<Id, View>;
		groupLayouts: Record<string, LayoutConfig>;
		surface?: string;
		cardContentInset?: boolean;
		insetHierarchy?: boolean;
		keepAlive?: boolean;
		tabCycleButtons?: boolean;
		hideTabBar?: boolean;
		disableDragAndDrop?: boolean;
		disableResizeSplits?: boolean;
		minWidthRatio?: number;
		minHeightRatio?: number;
		maxDepth?: number;
		singleTabFullWidth?: boolean;
		collapseInactiveTabs?: boolean;
		onFocus: () => void;
		onMove: (rect: NormalizedRect) => void;
		onToggleHostMaximize: () => void;
		onSplitPane: (viewId: Id, direction: PaneDirection) => void;
		onToggleTabMaximize: (viewId: Id) => void;
		onTogglePaneMaximize: (viewId: Id) => void;
		onCloseTab: (viewId: Id) => void;
		onAddTab: (tabGroup: TabGroupConfig) => void;
		onRenameTab: (tabId: Id, title: string) => void;
		onActivateTab: (viewId: Id | undefined) => void;
	} = $props();

	let dragHost: HTMLDivElement | null = null;

	type DragState = {
		pointerId: number;
		captureEl: HTMLElement;
		startX: number;
		startY: number;
		origin: NormalizedRect;
		active: boolean;
	};

	const DRAG_THRESHOLD_PX = 4;

	type ResizeState = {
		edge: ResizeEdge;
		startX: number;
		startY: number;
		origin: NormalizedRect;
	};

	let drag = $state<DragState | null>(null);
	let resize = $state<ResizeState | null>(null);
	let dragPreview = $state<NormalizedRect | null>(null);

	/** Must match `HorizonLayout` (`horizon-layout` + `data-surface`) so tabgroup/split CSS applies. */
	const baseClass = 'horizon-layout';
	const displayRect = $derived(dragPreview ?? frame.rect);
	const hostMaximized = $derived(frame.hostMaximized === true);

	const layoutRoot = $derived(frame.layout.root);
	const frameTitle = $derived.by(() => {
		if (frame.activeView) {
			const v = views.get(frame.activeView);
			if (v?.title) return v.title;
		}
		const root = frame.layout.root;
		if (root && 'tabs' in root && root.tabs.length > 0) {
			const id = root.tabs[root.activeTabIndex] ?? root.tabs[0];
			if (id) {
				const v = views.get(id);
				if (v?.title) return v.title;
			}
		}
		return 'Floating pane';
	});
	const tabMaximized = $derived(
		frame.layout.maximizedView && (frame.layout.maximizeMode ?? 'tab') === 'tab'
	);
	const tabMaximizedView = $derived(
		tabMaximized && frame.layout.maximizedView ? views.get(frame.layout.maximizedView) : undefined
	);
	const maximizedPaneViewId = $derived(
		frame.layout.maximizedView && frame.layout.maximizeMode === 'pane'
			? frame.layout.maximizedView
			: undefined
	);
	function rectStyle(rect: NormalizedRect): string {
		if (hostMaximized) return 'inset:8px;';
		return `left:${rect.x * 100}%;top:${rect.y * 100}%;width:${rect.w * 100}%;height:${rect.h * 100}%;`;
	}

	function clampRect(rect: NormalizedRect, hostW: number, hostH: number): NormalizedRect {
		const margin = 8;
		const minW = Math.max(0.12, minWidthRatio);
		const minH = Math.max(0.1, minHeightRatio);
		let w = Math.min(1, Math.max(minW, rect.w));
		let h = Math.min(1, Math.max(minH, rect.h));
		let x = clamp01(rect.x);
		let y = clamp01(rect.y);
		const pxW = w * hostW;
		const pxH = h * hostH;
		let pxX = x * hostW;
		let pxY = y * hostH;
		pxX = Math.min(Math.max(margin, pxX), hostW - pxW - margin);
		pxY = Math.min(Math.max(margin, pxY), hostH - pxH - margin);
		return { x: pxX / hostW, y: pxY / hostH, w, h };
	}

	function applyResize(
		origin: NormalizedRect,
		edge: ResizeEdge,
		dx: number,
		dy: number
	): NormalizedRect {
		let { x, y, w, h } = origin;
		const minW = Math.max(0.12, minWidthRatio);
		const minH = Math.max(0.1, minHeightRatio);
		if (edge.includes('e')) {
			w = Math.max(minW, origin.w + dx);
		}
		if (edge.includes('w')) {
			const nw = Math.max(minW, origin.w - dx);
			x = origin.x + (origin.w - nw);
			w = nw;
		}
		if (edge.includes('s')) {
			h = Math.max(minH, origin.h + dy);
		}
		if (edge.includes('n')) {
			const nh = Math.max(minH, origin.h - dy);
			y = origin.y + (origin.h - nh);
			h = nh;
		}
		return { x, y, w, h };
	}

	function onFramePointerDown(event: PointerEvent) {
		if (event.button !== 0 || hostMaximized) return;
		const target = event.target as HTMLElement;
		if (target.closest('button, input, textarea, [contenteditable="true"]')) return;
		const tabChrome = target.closest(
			'.horizon-layout-tabgroup__tab-bar, .horizon-layout-tabgroup__tabs, .horizon-layout-tabgroup__tab-title'
		);
		if (!tabChrome) return;
		const host = dragHost?.parentElement;
		if (!host) return;
		onFocus();
		drag = {
			pointerId: event.pointerId,
			captureEl: event.currentTarget as HTMLElement,
			startX: event.clientX,
			startY: event.clientY,
			origin: { ...frame.rect },
			active: false
		};
	}

	function onResizePointerDown(edge: ResizeEdge, event: PointerEvent) {
		if (hostMaximized) return;
		event.preventDefault();
		event.stopPropagation();
		onFocus();
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		resize = {
			edge,
			startX: event.clientX,
			startY: event.clientY,
			origin: { ...frame.rect }
		};
		dragPreview = { ...frame.rect };
	}

	function onPointerMove(event: PointerEvent) {
		const host = dragHost?.parentElement?.getBoundingClientRect();
		if (!host) return;
		if (drag) {
			if (!drag.active) {
				const dist = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
				if (dist < DRAG_THRESHOLD_PX) return;
				drag.active = true;
				try {
					drag.captureEl.setPointerCapture(drag.pointerId);
				} catch {
					// Ignore if pointer already released
				}
			}
			const dx = (event.clientX - drag.startX) / host.width;
			const dy = (event.clientY - drag.startY) / host.height;
			dragPreview = clampRect(
				{ ...drag.origin, x: drag.origin.x + dx, y: drag.origin.y + dy },
				host.width,
				host.height
			);
		}
		if (resize) {
			const dx = (event.clientX - resize.startX) / host.width;
			const dy = (event.clientY - resize.startY) / host.height;
			dragPreview = clampRect(
				applyResize(resize.origin, resize.edge, dx, dy),
				host.width,
				host.height
			);
		}
	}

	function onPointerUp() {
		if (dragPreview && (drag?.active || resize)) {
			onMove(dragPreview);
		}
		drag = null;
		resize = null;
		dragPreview = null;
	}

	function onFrameKeydown(event: KeyboardEvent) {
		if (event.target !== event.currentTarget || hostMaximized) return;
		const key = event.key;
		if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'ArrowUp' && key !== 'ArrowDown') {
			return;
		}
		const host = dragHost?.parentElement?.getBoundingClientRect();
		if (!host || host.width === 0 || host.height === 0) return;
		event.preventDefault();
		event.stopPropagation();
		onFocus();
		const stepX = 16 / host.width;
		const stepY = 16 / host.height;
		const next = { ...frame.rect };
		if (event.shiftKey) {
			if (key === 'ArrowRight') next.w += stepX;
			if (key === 'ArrowLeft') next.w -= stepX;
			if (key === 'ArrowDown') next.h += stepY;
			if (key === 'ArrowUp') next.h -= stepY;
		} else {
			if (key === 'ArrowRight') next.x += stepX;
			if (key === 'ArrowLeft') next.x -= stepX;
			if (key === 'ArrowDown') next.y += stepY;
			if (key === 'ArrowUp') next.y -= stepY;
		}
		onMove(clampRect(next, host.width, host.height));
	}

	function noopDrag(_event: DragEvent, _tabGroup: TabGroupConfig, _tabIds: Id[]) {}
	function noopHoverEnter(_tabGroup: TabGroupConfig, _target: DropTarget) {}
	function noopHoverExit(_tabGroup: TabGroupConfig) {}
	function noopCanDrop(_tabGroup: TabGroupConfig, _target: DropTarget) {
		return false;
	}
</script>

{#snippet paneActionsControl(viewId: Id)}
	<PaneActionsMenu
		onSplit={(direction) => onSplitPane(viewId, direction)}
		paneMaximized={isMaximizedForView(frame.layout, viewId, 'pane')}
		tabMaximized={isMaximizedForView(frame.layout, viewId, 'tab')}
		onTogglePaneMaximize={() => onTogglePaneMaximize(viewId)}
		onToggleTabMaximize={() => onToggleTabMaximize(viewId)}
		{hostMaximized}
		{onToggleHostMaximize}
	/>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	class="floating-frame"
	class:floating-frame--focused={focused}
	class:floating-frame--dim={dimmed}
	class:floating-frame--host-maximized={hostMaximized}
	class:floating-frame--dragging={drag?.active === true || resize !== null}
	style={rectStyle(displayRect)}
	style:z-index={frame.z}
	role="group"
	aria-label="{frameTitle} window"
	aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown"
	tabindex={focused ? 0 : -1}
	onpointerdown={() => onFocus()}
	onfocusin={() => onFocus()}
	onkeydown={onFrameKeydown}
	onpointermove={onPointerMove}
	onpointerup={onPointerUp}
	onpointercancel={onPointerUp}
>
	{#if !hostMaximized}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="floating-frame__resize floating-frame__resize--n"
			onpointerdown={(e) => onResizePointerDown('n', e)}
		></div>
		<div
			class="floating-frame__resize floating-frame__resize--s"
			onpointerdown={(e) => onResizePointerDown('s', e)}
		></div>
		<div
			class="floating-frame__resize floating-frame__resize--e"
			onpointerdown={(e) => onResizePointerDown('e', e)}
		></div>
		<div
			class="floating-frame__resize floating-frame__resize--w"
			onpointerdown={(e) => onResizePointerDown('w', e)}
		></div>
		<div
			class="floating-frame__resize floating-frame__resize--ne"
			onpointerdown={(e) => onResizePointerDown('ne', e)}
		></div>
		<div
			class="floating-frame__resize floating-frame__resize--nw"
			onpointerdown={(e) => onResizePointerDown('nw', e)}
		></div>
		<div
			class="floating-frame__resize floating-frame__resize--se"
			onpointerdown={(e) => onResizePointerDown('se', e)}
		></div>
		<div
			class="floating-frame__resize floating-frame__resize--sw"
			onpointerdown={(e) => onResizePointerDown('sw', e)}
		></div>
	{/if}

	<div
		bind:this={dragHost}
		class="floating-frame__pane {baseClass}"
		data-surface={surface}
		data-hl-card-content-inset={surface === 'card' && cardContentInset ? 'true' : undefined}
		data-hl-inset-hierarchy={insetHierarchy ? 'true' : undefined}
		data-collapse-inactive-tabs={collapseInactiveTabs ? 'true' : undefined}
		onpointerdown={onFramePointerDown}
	>
		{#if tabMaximized && frame.layout.maximizedView}
			<div class="{baseClass}__maximized-frame {baseClass}__content--maximized">
				<div class="{baseClass}__toolbar {baseClass}__toolbar--maximized">
					<span class="{baseClass}__tab-title">
						{tabMaximizedView?.title ?? frame.layout.maximizedView}
					</span>
					<button
						type="button"
						class="{baseClass}__maximized-exit"
						title="Exit tab fullscreen (Esc)"
						aria-label="Exit tab fullscreen"
						onclick={() => onToggleTabMaximize(frame.layout.maximizedView!)}
					>
						<ZedExpandIcon expanded />
					</button>
				</div>
				<div class="{baseClass}__content">
					{#if tabMaximizedView}
						{@render tabMaximizedView.snippet()}
					{/if}
				</div>
			</div>
		{:else if layoutRoot}
			<LayoutNode
				bind:config={frame.layout.root as NodeConfig}
				{views}
				tabgroupControls={[paneActionsControl]}
				activeTabControls={[]}
				{singleTabFullWidth}
				{collapseInactiveTabs}
				{disableResizeSplits}
				{disableDragAndDrop}
				isDragging={false}
				onStartTabDrag={noopDrag}
				onHoverEnter={noopHoverEnter}
				onHoverExit={noopHoverExit}
				canDrop={noopCanDrop}
				remainingDepth={maxDepth}
				showSplitRatio={false}
				{minWidthRatio}
				{minHeightRatio}
				{hideTabBar}
				keyboardControls={{}}
				formatRatio={(r) => `${Math.round(r * 100)}%`}
				formatRatioForAria={(r) => Math.round(r * 100)}
				{baseClass}
				{keepAlive}
				{tabCycleButtons}
				{onAddTab}
				{onRenameTab}
				{onCloseTab}
				onActivate={(tg) => {
					const id = tg.tabs[tg.activeTabIndex];
					onActivateTab(id);
				}}
				activeView={frame.activeView}
				{groupLayouts}
				{maximizedPaneViewId}
			/>
		{/if}
	</div>
</div>

<style>
	.floating-frame {
		position: absolute;
		display: flex;
		flex-direction: column;
		border: 1px solid var(--hl-frame);
		border-radius: var(--hl-radius);
		background: var(--hl-bg);
		box-shadow: 0 8px 24px color-mix(in srgb, black 40%, transparent);
		min-width: 12rem;
		min-height: 8rem;
		box-sizing: border-box;
		overflow: hidden;
	}

	.floating-frame--host-maximized {
		position: absolute;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		width: auto !important;
		height: auto !important;
	}

	.floating-frame--focused {
		border-color: color-mix(in srgb, var(--hl-local-accent) 40%, var(--hl-frame));
		box-shadow: 0 12px 28px color-mix(in srgb, black 48%, transparent);
	}

	.floating-frame--dim {
		filter: brightness(var(--hl-pane-inactive-brightness, 0.86));
	}

	.floating-frame:focus-visible {
		outline: 2px solid var(--hl-local-accent);
		outline-offset: -2px;
	}

	.floating-frame--dragging {
		opacity: 0.96;
	}

	@media (prefers-reduced-motion: reduce) {
		.floating-frame {
			transition: none;
		}
	}

	.floating-frame__pane {
		flex: 1;
		min-height: 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
		padding: 0;
		background: transparent;
	}

	.floating-frame__pane :global(> .horizon-layout-tabgroup) {
		margin: 0;
		border: none;
		border-radius: 0;
	}

	.floating-frame__resize {
		position: absolute;
		z-index: 4;
	}

	.floating-frame__resize--n {
		top: 0;
		left: 10px;
		right: 10px;
		height: 3px;
		cursor: ns-resize;
	}
	.floating-frame__resize--s {
		bottom: 0;
		left: 10px;
		right: 10px;
		height: 8px;
		cursor: ns-resize;
	}
	.floating-frame__resize--e {
		right: 0;
		top: 10px;
		bottom: 10px;
		width: 8px;
		cursor: ew-resize;
	}
	.floating-frame__resize--w {
		left: 0;
		top: 10px;
		bottom: 10px;
		width: 8px;
		cursor: ew-resize;
	}
	.floating-frame__resize--ne {
		top: 0;
		right: 0;
		width: 8px;
		height: 8px;
		cursor: nesw-resize;
	}
	.floating-frame__resize--nw {
		top: 0;
		left: 0;
		width: 8px;
		height: 8px;
		cursor: nwse-resize;
	}
	.floating-frame__resize--se {
		bottom: 0;
		right: 0;
		width: 12px;
		height: 12px;
		cursor: nwse-resize;
	}
	.floating-frame__resize--sw {
		bottom: 0;
		left: 0;
		width: 12px;
		height: 12px;
		cursor: nesw-resize;
	}
</style>
