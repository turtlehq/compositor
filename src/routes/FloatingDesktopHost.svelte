<script lang="ts">
	import type { Id, LayoutConfig, TabGroupConfig, View } from '$lib/types.js';
	import EmptyPane from './EmptyPane.svelte';
	import FloatingPaneFrame from './FloatingPaneFrame.svelte';
	import type { FloatingFrameState } from './floatingWorkspace.js';
	import type { NormalizedRect } from './compositor/floatingTypes.js';
	import { SvelteMap } from 'svelte/reactivity';

	type PaneDirection = 'left' | 'right' | 'up' | 'down';

	let {
		frameOrder = [],
		frames = {},
		focusedFrameId = null,
		views,
		groupLayouts = {},
		highlightFocusedPane = true,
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
		onFocusFrame,
		onMoveFrame,
		onToggleHostMaximize,
		onSplitPane,
		onToggleTabMaximize,
		onTogglePaneMaximize,
		onCloseTab,
		onAddTab,
		onRenameTab,
		onActivateTab,
		onOpenEditor,
		onOpenTerminal,
		onOpenNote,
		onOpenGroup
	}: {
		frameOrder: string[];
		frames: Record<string, FloatingFrameState>;
		focusedFrameId: string | null;
		views: SvelteMap<Id, View>;
		groupLayouts?: Record<string, LayoutConfig>;
		highlightFocusedPane?: boolean;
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
		onFocusFrame: (frameId: string) => void;
		onMoveFrame: (frameId: string, rect: NormalizedRect) => void;
		onToggleHostMaximize: (frameId: string) => void;
		onSplitPane: (frameId: string, viewId: Id, direction: PaneDirection) => void;
		onToggleTabMaximize: (frameId: string, viewId: Id) => void;
		onTogglePaneMaximize: (frameId: string, viewId: Id) => void;
		onCloseTab: (frameId: string, viewId: Id) => void;
		onAddTab: (frameId: string, tabGroup: TabGroupConfig) => void;
		onRenameTab: (tabId: Id, title: string) => void;
		onActivateTab: (frameId: string, viewId: Id | undefined) => void;
		onOpenEditor?: () => void;
		onOpenTerminal?: () => void;
		onOpenNote?: () => void;
		onOpenGroup?: () => void;
	} = $props();

	const sortedFrames = $derived(
		[...frameOrder]
			.map((id) => frames[id])
			.filter((f): f is FloatingFrameState => Boolean(f))
			.sort((a, b) => a.z - b.z || a.id.localeCompare(b.id))
	);

	const isEmpty = $derived(sortedFrames.length === 0);
</script>

<div class="floating-desktop" role="application" aria-label="Floating desktop">
	{#if isEmpty}
		<EmptyPane {onOpenEditor} {onOpenTerminal} {onOpenNote} {onOpenGroup} />
	{:else}
		{#each sortedFrames as frame (frame.id)}
			{@const focused = focusedFrameId === frame.id}
			<FloatingPaneFrame
				{frame}
				{focused}
				dimmed={highlightFocusedPane && !focused}
				{views}
				{groupLayouts}
				{surface}
				{cardContentInset}
				{insetHierarchy}
				{keepAlive}
				{tabCycleButtons}
				{hideTabBar}
				{disableDragAndDrop}
				{disableResizeSplits}
				{minWidthRatio}
				{minHeightRatio}
				{maxDepth}
				{singleTabFullWidth}
				{collapseInactiveTabs}
				onFocus={() => onFocusFrame(frame.id)}
				onMove={(rect) => onMoveFrame(frame.id, rect)}
				onToggleHostMaximize={() => onToggleHostMaximize(frame.id)}
				onSplitPane={(viewId, direction) => onSplitPane(frame.id, viewId, direction)}
				onToggleTabMaximize={(viewId) => onToggleTabMaximize(frame.id, viewId)}
				onTogglePaneMaximize={(viewId) => onTogglePaneMaximize(frame.id, viewId)}
				onCloseTab={(viewId) => onCloseTab(frame.id, viewId)}
				onAddTab={(tabGroup) => onAddTab(frame.id, tabGroup)}
				{onRenameTab}
				onActivateTab={(viewId) => onActivateTab(frame.id, viewId)}
			/>
		{/each}
	{/if}
</div>

<style>
	.floating-desktop {
		position: relative;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
		background: var(--hl-bg);
		overflow: hidden;
	}
</style>
