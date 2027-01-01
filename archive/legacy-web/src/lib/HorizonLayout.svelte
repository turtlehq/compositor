<script lang="ts">
	import { mount, onMount, tick, unmount, untrack, type Snippet } from 'svelte';
	import type {
		Id,
		KeyboardControls,
		LayoutConfig,
		Motion,
		NodeConfig,
		ParentEntry,
		SplitConfig,
		TabGroupConfig,
		View
	} from './types.ts';
	import HorizonTabGroup from './TabGroup.svelte';
	import HorizonPopoutContent from './PopoutContent.svelte';
	import ZedExpandIcon from './icons/ZedExpandIcon.svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import {
		buildNodeParentMap,
		simplifyTabGroup,
		areConfigsEquivalent,
		mirrorActiveTabIndices,
		nodeConfigType,
		cloneConfig,
		validateConfig,
		ensureTabGroupIds
	} from './utils.ts';
	import {
		findFirstTabGroup,
		findTabGroupForViewId,
		focusViewTab,
		selectAdjacentTabDrillingGroups,
		primaryActiveTabId,
		nodeContainsViewId,
		tabGroupContainsActiveView,
		GROUP_VIEW_PREFIX
	} from './operations.ts';
	import {
		DEFAULT_MIN_WIDTH_RATIO,
		DEFAULT_MIN_HEIGHT_RATIO,
		dropTargetType,
		getModifier
	} from './internal-utils.ts';
	import type { DropSide, DropTarget } from './internal-types.ts';
	import {
		computeLayoutRects,
		contentRectForPane,
		type PaneRect,
		type Rect,
		type ResizerRect
	} from './rectSolver.ts';
	import { commitDropHover, computeDropHover, type DropHoverResult } from './core/dropHover.ts';
	import { isPaneGrouped, paneTabBarHeight } from './core/grouping.ts';
	import {
		applySplitRatio,
		equalizeSplitRatio,
		pointerToSplitRatio,
		splitBoundsForIndex
	} from './core/resize.ts';
	import {
		computePaneEntryFromRect,
		computeReflowTransform,
		createSpringRectState,
		GHOST_CLEANUP_GRACE_MS,
		GHOST_LERP_SPEED,
		inferPaneEntrySide,
		layoutPaneRectsChanged,
		lerpRect,
		type MotionCause,
		reflowTransformStyle,
		resolveAnimationLeaf,
		RETIRE_DURATION_MS,
		springParamsForCurve,
		type SpringRectState,
		stepSpringRect
	} from './motion.ts';

	interface Popout {
		window: Window;
		mountedContent: Record<string, unknown>;
		handleClose: () => void;
	}

	type Direction = 'left' | 'right' | 'up' | 'down';

	// State held for the duration of a drag operation.
	type DragData = {
		configBeforeDrag: LayoutConfig;
		// One id for a single-tab drag, or the whole group's tabs for a bar drag.
		tabIds: Id[];
		activeTabId: Id;
		// The tab group and drop target currently being hovered over, or null.
		hover: { tabGroup: TabGroupConfig; target: DropTarget } | null;
	};

	// State held for the duration of a pointer drag operation (ADR-0010, ADR-0012).
	type PointerDropHover = DropHoverResult;

	type PointerDragState = {
		pointerId: number;
		mode: 'tab' | 'group';
		tabGroup: TabGroupConfig;
		sourcePaneId: Id;
		tabIds: Id[];
		activeTabId: Id;
		startX: number;
		startY: number;
		clientX: number;
		clientY: number;
		grabOffsetX: number;
		grabOffsetY: number;
		grabWidth: number;
		grabHeight: number;
		active: boolean;
		hover: PointerDropHover | null;
	};

	let {
		config = $bindable(),
		views,
		tabgroupControls = [],
		activeTabControls = [],
		disableResizeSplits = false,
		disableDragAndDrop = false,
		showSplitRatio = false,
		minWidthRatio = DEFAULT_MIN_WIDTH_RATIO,
		minHeightRatio = DEFAULT_MIN_HEIGHT_RATIO,
		minPaneW = 180,
		minPaneH = 120,
		maxDepth = 6,
		hideTabBar = false,
		keyboardEnabled = true,
		keyboardControls = {
			splitControls: [
				// Escape deselects/Blurs the split resizer.
				{
					shortcuts: [{ key: 'Escape' }],
					action: (_, event) => (event.currentTarget as HTMLElement).blur()
				},
				// Arrow keys move the resizer by 1 % steps.
				{
					shortcuts: [{ key: 'ArrowLeft' }, { key: 'ArrowUp' }],
					action: (data) =>
						moveSplit(data.config, data.index, data.config.splitPoints[data.index]! - 0.01)
				},
				{
					shortcuts: [{ key: 'ArrowRight' }, { key: 'ArrowDown' }],
					action: (data) =>
						moveSplit(data.config, data.index, data.config.splitPoints[data.index]! + 0.01)
				},
				// Shift → 10 % steps.
				{
					shortcuts: [
						{ modifier: 'shift', key: 'ArrowLeft' },
						{ modifier: 'shift', key: 'ArrowUp' }
					],
					action: (data) =>
						moveSplit(data.config, data.index, data.config.splitPoints[data.index]! - 0.1)
				},
				{
					shortcuts: [
						{ modifier: 'shift', key: 'ArrowRight' },
						{ modifier: 'shift', key: 'ArrowDown' }
					],
					action: (data) =>
						moveSplit(data.config, data.index, data.config.splitPoints[data.index]! + 0.1)
				},
				// Ctrl → 0.1 % steps.
				{
					shortcuts: [
						{ modifier: 'ctrl', key: 'ArrowLeft' },
						{ modifier: 'ctrl', key: 'ArrowUp' }
					],
					action: (data) =>
						moveSplit(data.config, data.index, data.config.splitPoints[data.index]! - 0.001)
				},
				{
					shortcuts: [
						{ modifier: 'ctrl', key: 'ArrowRight' },
						{ modifier: 'ctrl', key: 'ArrowDown' }
					],
					action: (data) =>
						moveSplit(data.config, data.index, data.config.splitPoints[data.index]! + 0.001)
				},
				// Alt → 0.01 % steps.
				{
					shortcuts: [
						{ modifier: 'alt', key: 'ArrowLeft' },
						{ modifier: 'alt', key: 'ArrowUp' }
					],
					action: (data) =>
						moveSplit(data.config, data.index, data.config.splitPoints[data.index]! - 0.0001)
				},
				{
					shortcuts: [
						{ modifier: 'alt', key: 'ArrowRight' },
						{ modifier: 'alt', key: 'ArrowDown' }
					],
					action: (data) =>
						moveSplit(data.config, data.index, data.config.splitPoints[data.index]! + 0.0001)
				},
				// Home -> snap the resizer to the minimum valid position.
				{
					shortcuts: [{ key: 'Home' }],
					action: (data) => moveSplit(data.config, data.index, 0)
				},
				// End -> snap the resizer to the maximum valid position.
				{
					shortcuts: [{ key: 'End' }],
					action: (data) => moveSplit(data.config, data.index, 1)
				}
			],
			tabGroupControls: [
				// Escape Unselects/Blurs the tab group.
				{
					shortcuts: [{ key: 'Escape' }],
					action: (_, event) => (event.currentTarget as HTMLElement).blur()
				},
				// Arrow keys cycle the active tab.
				{
					shortcuts: [{ key: 'ArrowRight' }, { key: 'ArrowDown' }],
					action: (tg) => selectTab(tg, (tg.activeTabIndex + 1) % tg.tabs.length)
				},
				{
					shortcuts: [{ key: 'ArrowLeft' }, { key: 'ArrowUp' }],
					action: (tg) => selectTab(tg, (tg.activeTabIndex + tg.tabs.length - 1) % tg.tabs.length)
				},
				// Home/End -> select the first/last tab.
				{
					shortcuts: [{ key: 'Home' }],
					action: (tg) => selectTab(tg, 0)
				},
				{
					shortcuts: [{ key: 'End' }],
					action: (tg) => selectTab(tg, tg.tabs.length - 1)
				},
				// Shift + Arrow reorders tabs within the group.
				{
					shortcuts: [
						{ modifier: 'shift', key: 'ArrowRight' },
						{ modifier: 'shift', key: 'ArrowDown' }
					],
					action: (tg) => moveTabToIndex(tg, (tg.activeTabIndex + 1) % tg.tabs.length)
				},
				{
					shortcuts: [
						{ modifier: 'shift', key: 'ArrowLeft' },
						{ modifier: 'shift', key: 'ArrowUp' }
					],
					action: (tg) =>
						moveTabToIndex(tg, (tg.activeTabIndex + tg.tabs.length - 1) % tg.tabs.length)
				},
				// Shift + Home/End moves the active tab to the start/end of the group.
				{
					shortcuts: [{ modifier: 'shift', key: 'Home' }],
					action: (tg) => moveTabToIndex(tg, 0)
				},
				{
					shortcuts: [{ modifier: 'shift', key: 'End' }],
					action: (tg) => moveTabToIndex(tg, tg.tabs.length - 1)
				},
				// Ctrl + Arrow moves the active tab to the nearest group in that direction.
				// Ctrl + Shift + Arrow does too, for hosts that bind Ctrl + Arrow to pane focus.
				{
					shortcuts: [
						{ modifier: 'ctrl', key: 'ArrowRight' },
						{ modifier: 'ctrl+shift', key: 'ArrowRight' }
					],
					action: (tg) => moveActiveTabToClosestTabGroup(tg, 'right')
				},
				{
					shortcuts: [
						{ modifier: 'ctrl', key: 'ArrowDown' },
						{ modifier: 'ctrl+shift', key: 'ArrowDown' }
					],
					action: (tg) => moveActiveTabToClosestTabGroup(tg, 'down')
				},
				{
					shortcuts: [
						{ modifier: 'ctrl', key: 'ArrowLeft' },
						{ modifier: 'ctrl+shift', key: 'ArrowLeft' }
					],
					action: (tg) => moveActiveTabToClosestTabGroup(tg, 'left')
				},
				{
					shortcuts: [
						{ modifier: 'ctrl', key: 'ArrowUp' },
						{ modifier: 'ctrl+shift', key: 'ArrowUp' }
					],
					action: (tg) => moveActiveTabToClosestTabGroup(tg, 'up')
				},
				// Ctrl + Home/End moves the active tab to the first/last group in the layout.
				{
					shortcuts: [{ modifier: 'ctrl', key: 'Home' }],
					action: (tg) => moveActiveTabToTabGroup(tg, firstTabGroup())
				},
				{
					shortcuts: [{ modifier: 'ctrl', key: 'End' }],
					action: (tg) => moveActiveTabToTabGroup(tg, lastTabGroup())
				},
				// Alt + Arrow splits the active tab out into a new pane in that direction.
				{
					shortcuts: [{ modifier: 'alt', key: 'ArrowRight' }],
					action: (tg) => splitTabGroup(tg, 'right')
				},
				{
					shortcuts: [{ modifier: 'alt', key: 'ArrowDown' }],
					action: (tg) => splitTabGroup(tg, 'down')
				},
				{
					shortcuts: [{ modifier: 'alt', key: 'ArrowLeft' }],
					action: (tg) => splitTabGroup(tg, 'left')
				},
				{
					shortcuts: [{ modifier: 'alt', key: 'ArrowUp' }],
					action: (tg) => splitTabGroup(tg, 'up')
				}
			]
		},
		formatRatio = (ratio: number) => `${(ratio * 100).toFixed(2)}%`,
		formatRatioForAria = (ratio: number) => Number((ratio * 100).toFixed(2)),
		onPopoutClose,
		onPopoutBlocked,
		baseClass = 'horizon-layout',
		skipValidation = false,
		onAddTab,
		paneToolbar,
		keepAlive = false,
		tabCycleButtons = false,
		fullWidthTabs = false,
		singleTabFullWidth = false,
		collapseInactiveTabs = false,
		groupLayouts,
		onCycleTab,
		onRenameTab,
		toolbarStart,
		toolbarEnd,
		onCloseTab,
		onCloseGroup,
		onResizeCommit,
		surface = 'flush',
		cardContentInset = false,
		insetHierarchy = false,
		activeView = $bindable(undefined),
		onActiveViewChange,
		dimOtherPanes = true,
		dimOtherPanesOnHover = undefined,
		paneFocusChrome = true,
		motion = 'full',
		statusBar,
		inlinePaneChrome = true
	}: {
		/** The layout configuration. Bind this to keep it in sync with user interactions. */
		config: LayoutConfig;
		/** Map from view Id to its View descriptor. */
		views: SvelteMap<Id, View>;
		/** Snippets on the right edge of each tab bar (e.g. split / pane maximize). */
		tabgroupControls?: Snippet<[Id]>[];
		/** On the active tab only — tab-level actions (e.g. tab fullscreen). */
		activeTabControls?: Snippet<[Id]>[];
		/** Prevent the user from dragging split dividers. */
		disableResizeSplits?: boolean;
		/** Prevent drag-and-drop tab rearrangement. */
		disableDragAndDrop?: boolean;
		/** Show the current split ratio as a floating label while resizing. */
		showSplitRatio?: boolean;
		/** Minimum allowed width as a fraction of the split container. */
		minWidthRatio?: number;
		/** Minimum allowed height as a fraction of the split container. */
		minHeightRatio?: number;
		/** Minimum leaf pane width in pixels (rect solver + min-size shake). Default: 180. */
		minPaneW?: number;
		/** Minimum leaf pane height in pixels (rect solver + min-size shake). Default: 120. */
		minPaneH?: number;
		/** Maximum nesting depth for splits (prevents infinite subdivision). */
		maxDepth?: number;
		/** Hide the tab bar entirely (useful when every group has exactly one tab). */
		hideTabBar?: boolean;
		/** Override the default keyboard shortcuts for splits and tab groups. */
		keyboardControls?: KeyboardControls;
		/** Format a split ratio as a display string. Default: "50.00%". */
		formatRatio?: (ratio: number) => string;
		/** Format a split ratio as a number for aria-valuenow. Default: 50.00. */
		formatRatioForAria?: (ratio: number) => number;
		/** Called when a popout window is closed by the user. */
		onPopoutClose?: (viewId: Id) => void;
		/**
		 * Called when the browser blocks a popout window after the fallback timeout.
		 * If not provided, the blocked tab is automatically moved into the main layout.
		 */
		onPopoutBlocked?: (id: Id) => void;
		/** Root CSS class applied to the layout element and used as a BEM prefix. */
		baseClass?: string;
		/**
		 * Skip config validation on every update. Set this when you have already
		 * validated the config yourself (e.g. with validateConfig) and want to avoid
		 * the redundant check.
		 */
		skipValidation?: boolean;
		/** Optional callback invoked when user clicks the '+' add tab button in a tab group. */
		onAddTab?: (tabGroup: TabGroupConfig) => void;
		/** Optional snippet rendered as a pane toolbar at the top of active tab content. */
		paneToolbar?: Snippet<[Id]>;
		/** Keep visited tabs mounted (hidden) so their state survives switches. */
		keepAlive?: boolean;
		/** Show prev/next cycle buttons on tab groups with more than one tab. */
		tabCycleButtons?: boolean;
		/** Stretch tabs evenly across the tab bar (sets `data-full-width-tabs` on the root). */
		fullWidthTabs?: boolean;
		/** Stretch a lone tab across the pane tab bar (`data-hl-single-tab`). */
		singleTabFullWidth?: boolean;
		/**
		 * Collapse inactive tabs to an icon chip and expand the active tab with its title.
		 * Sets `data-collapse-inactive-tabs` on the root.
		 */
		collapseInactiveTabs?: boolean;
		/** Group layouts for nested group panes; enables drilling tab navigation. */
		groupLayouts?: Record<string, LayoutConfig>;
		/** Optional callback invoked when next/prev tab is cycled in a tab group. */
		onCycleTab?: (tabGroup: TabGroupConfig, delta: -1 | 1) => void;
		/** Called with the committed title when a tab is renamed inline. */
		onRenameTab?: (tabId: Id, title: string) => void;
		/** Content rendered at the start (left) of every pane toolbar. */
		toolbarStart?: Snippet<[Id]>;
		/** Content rendered at the end (right) of every pane toolbar. */
		toolbarEnd?: Snippet<[Id]>;
		/** When false, pane actions belong in `toolbarEnd` instead of tabs / tab bar. */
		inlinePaneChrome?: boolean;
		/** When provided, each tab gets a built-in close button. */
		onCloseTab?: (viewId: Id) => void;
		/** When provided, panes show a close-group button (with multi-tab alert dialog). */
		onCloseGroup?: (tabGroup: TabGroupConfig) => void;
		/** Coalesced resize commit fired once on pointerup or double-click equalize (ADR-0011). */
		onResizeCommit?: (split: SplitConfig, index: number, ratio: number) => void;
		/** Chrome surface style. Default: 'flush' (tabs fused to the pane body). */
		surface?: 'flush' | 'card' | 'inset';
		/** Card surface: gutter margin around pane body below tabs. */
		cardContentInset?: boolean;
		/**
		 * Pad nested group panes so a layout-within-a-layout reads as an inset
		 * region. Card already insets; this extends the gutter to `flush` / `inset`.
		 */
		insetHierarchy?: boolean;
		/** The active pane's view id. Updated on hover/focus and tab changes. */
		activeView?: Id;
		/** Called when the active pane changes. */
		onActiveViewChange?: (viewId: Id) => void;
		/** When true, hovering over any pane slightly dims all other unhovered panes. Default: true. */
		dimOtherPanes?: boolean;
		/** Alias for dimOtherPanes. */
		dimOtherPanesOnHover?: boolean;
		/** When false, inactive panes are not dimmed and active tabs use the normal accent edge. */
		paneFocusChrome?: boolean;
		/**
		 * Motion intensity for micro-interactions and animations. Also exposed as
		 * a `data-motion` attribute on the root so consumers can gate their own
		 * chrome (drawers, sidebars, overlays). Default: 'full'.
		 */
		motion?: Motion;
		/**
		 * Optional content rendered in a bottom status-bar region. The snippet is
		 * placed inside a grid footer with left/center/right columns; use the
		 * `horizon-layout__status-bar-cluster`, `__status-bar-center` and
		 * `__status-bar-item` helpers to build the bar.
		 */
		statusBar?: Snippet;
		/**
		 * When false, this instance ignores window-level keyboard shortcuts. Use
		 * when mounting several instances at once (e.g. one per workspace) so only
		 * the active instance reacts to window-level keys such as Escape.
		 * Default: true.
		 */
		keyboardEnabled?: boolean;
	} = $props();

	let shouldDimOtherPanes = $derived(dimOtherPanesOnHover ?? dimOtherPanes);

	// The layout operates on a validated internal copy so that invalid external
	// configs are caught at the boundary without corrupting the running state.
	// This also permits the drag-and-drop logic to make temporary modifications (hiding the currently dragged tab)
	// without affecting the external config until the drag is complete.
	let internalConfig = $state<LayoutConfig | null>(null);
	let dragData = $state<DragData | null>(null);

	// ── Active pane model ──
	// The active pane is the tab group under the pointer (hover) or keyboard
	// focus. Its active tab is the target for the action catalog / layout handle,
	// so consumers never re-implement focus tracking.
	function resolveActiveLeaf(viewId: Id, seen = new Set<Id>()): Id {
		if (seen.has(viewId)) return viewId;
		seen.add(viewId);
		if (groupLayouts) {
			const isPrefixed = viewId.startsWith(GROUP_VIEW_PREFIX);
			const gid = isPrefixed ? viewId.slice(GROUP_VIEW_PREFIX.length) : viewId;
			const inner = groupLayouts[gid] ?? groupLayouts[viewId];
			if (inner?.root) {
				const innerLeaf = primaryActiveTabId(inner);
				if (innerLeaf) return resolveActiveLeaf(innerLeaf, seen);
			}
		}
		return viewId;
	}

	function activateGroup(tabGroup: TabGroupConfig) {
		const raw = tabGroup.tabs[tabGroup.activeTabIndex];
		if (!raw) return;
		const next = resolveActiveLeaf(raw);
		if (next !== activeView) {
			activeView = next;
			onActiveViewChange?.(next);
		}
	}

	/** After a split or drag-drop that creates or moves a pane, select and focus it. */
	function selectActiveView(viewId: Id) {
		const next = resolveActiveLeaf(viewId);
		if (next !== activeView) {
			activeView = next;
			onActiveViewChange?.(next);
		}
		focusViewTab(next);
	}

	function handleCycleTab(tabGroup: TabGroupConfig, delta: -1 | 1) {
		if (onCycleTab) {
			onCycleTab(tabGroup, delta);
			return;
		}
		if (groupLayouts && internalConfig) {
			const activeId = tabGroup.tabs[tabGroup.activeTabIndex] ?? activeView;
			if (activeId) {
				const result = selectAdjacentTabDrillingGroups(
					internalConfig,
					activeId,
					delta,
					groupLayouts
				);
				if (result) {
					if (
						!mirrorActiveTabIndices(internalConfig, result.config) ||
						!areConfigsEquivalent(internalConfig, result.config)
					) {
						internalConfig = result.config;
					}
					for (const [gid, glayout] of Object.entries(result.groupUpdates)) {
						const existing = groupLayouts[gid];
						if (
							existing &&
							mirrorActiveTabIndices(existing, glayout) &&
							areConfigsEquivalent(existing, glayout)
						) {
							continue;
						}
						groupLayouts[gid] = glayout;
					}
					if (result.focusViewId) {
						activeView = result.focusViewId;
						onActiveViewChange?.(result.focusViewId);
					}
					return;
				}
			}
		}
		const next = tabGroup.activeTabIndex + delta;
		if (next >= 0 && next < tabGroup.tabs.length) {
			tabGroup.activeTabIndex = next;
		}
	}

	function resolveOuterTabGroupForView(
		root: NodeConfig,
		viewId: Id,
		seen = new Set<Id>()
	): TabGroupConfig | null {
		if (seen.has(viewId)) return null;
		seen.add(viewId);
		const direct = findTabGroupForViewId(root, viewId);
		if (direct) return direct;
		if (groupLayouts) {
			for (const [gid, glayout] of Object.entries(groupLayouts)) {
				if (glayout?.root && findTabGroupForViewId(glayout.root, viewId)) {
					const parent =
						findTabGroupForViewId(root, gid) ??
						(gid.startsWith(GROUP_VIEW_PREFIX)
							? findTabGroupForViewId(root, gid.slice(GROUP_VIEW_PREFIX.length))
							: findTabGroupForViewId(root, `${GROUP_VIEW_PREFIX}${gid}`));
					if (parent) return parent;
					return resolveOuterTabGroupForView(root, gid, seen);
				}
			}
		}
		return null;
	}

	// Keep `activeView` pointing at a live tab: seed it on first render, follow
	// the active group as its active tab changes, and ignore removed views.
	$effect(() => {
		void internalConfig;
		const root = internalConfig?.root;
		if (!root) return;
		if (!activeView) {
			const first = findFirstTabGroup(root);
			const raw = first.tabs[first.activeTabIndex];
			if (raw) {
				const next = resolveActiveLeaf(raw);
				activeView = next;
				onActiveViewChange?.(next);
			}
			return;
		}
		const group = resolveOuterTabGroupForView(root, activeView);
		if (!group) return;
		const raw = group.tabs[group.activeTabIndex];
		if (raw) {
			const next = resolveActiveLeaf(raw);
			if (next !== activeView) {
				activeView = next;
				onActiveViewChange?.(next);
			}
		}
	});

	// Precomputed map from every NodeConfig to its parent split + child index.
	// Rebuilt whenever internalConfig changes.
	//
	// This isn't the most performant approach, but
	// it has the advantage of being simpler than
	// incrementally maintaining the map during tree mutations
	// or using a cache with complex invalidation logic.
	let nodeParentMap: Map<NodeConfig, ParentEntry> = $derived(
		internalConfig?.root
			? buildNodeParentMap(internalConfig.root)
			: new Map<NodeConfig, ParentEntry>()
	);

	// Propagate external config changes → internalConfig.
	//
	// External config is always authoritative.
	// If it changes during a drag operation, the drag is cancelled
	// and the new config is applied immediately.
	$effect(() => {
		const inputConfig = config;

		// Read internal state untracked so tab clicks, which mutate internalConfig
		// first, do not re-run this effect and snap the click back from stale external.
		const applied = untrack(() => {
			if (!internalConfig) return false;
			if (areConfigsEquivalent(internalConfig, inputConfig)) return true;
			// Tab switches, in-group reorders, and maximize-follow keep the same
			// panes. Patch the live tree so Split keeps node identity; cloning would
			// remount every pane and replay `hl-pane-in`.
			return (
				mirrorActiveTabIndices(internalConfig, inputConfig) &&
				areConfigsEquivalent(internalConfig, inputConfig)
			);
		});
		if (applied) return;

		if (untrack(() => dragData)) {
			dragData = null;
		}

		internalConfig = createInternalConfig(
			inputConfig,
			untrack(() => internalConfig?.root)
		);
	});

	// Propagate internalConfig changes → external config binding.
	// Skipped while a drag is in progress to avoid propagating temporary intermediate states.
	$effect(() => {
		if (dragData || !internalConfig) return;
		const external = untrack(() => config);
		if (areConfigsEquivalent(internalConfig, external)) return;

		// Tab switches and in-group reorders only change activation or tab order.
		// Patch in place so we do not replace the config tree.
		if (external && mirrorActiveTabIndices(external, internalConfig)) {
			if (areConfigsEquivalent(internalConfig, external)) return;
		}

		config = cloneConfig(internalConfig);
	});

	// Validates and deep-clones an external LayoutConfig, ensuring every leaf pane
	// has a stable `id` (reusing previous pane ids where tab overlap matches).
	// Returns null and logs an error if any constraint is violated.
	function createInternalConfig(input: LayoutConfig, prevRoot?: NodeConfig): LayoutConfig | null {
		if (!skipValidation) {
			if (minWidthRatio < 0 || minWidthRatio > 0.5) {
				console.error('HorizonLayout: minWidthRatio must be between 0 and 0.5');
				return null;
			}
			if (minHeightRatio < 0 || minHeightRatio > 0.5) {
				console.error('HorizonLayout: minHeightRatio must be between 0 and 0.5');
				return null;
			}
			if (maxDepth < 1) {
				console.error('HorizonLayout: maxDepth must be at least 1');
				return null;
			}

			try {
				validateConfig(input, views, { minWidthRatio, minHeightRatio });
			} catch (e) {
				console.error(`HorizonLayout: ${(e as Error).message}`);
				return null;
			}
		}

		const cloned = cloneConfig(input);
		ensureTabGroupIds(cloned.root, prevRoot);
		return cloned;
	}

	function moveSplit(
		split: SplitConfig,
		index: number,
		ratio: number,
		bounds?: { min: number; max: number }
	) {
		const resolved = bounds ?? splitBoundsForIndex(split, index, minWidthRatio, minHeightRatio);
		applySplitRatio(split, index, ratio, resolved);
	}

	function selectTab(tabGroup: TabGroupConfig, index: number) {
		if (index !== tabGroup.activeTabIndex) tabGroup.activeTabIndex = index;
	}

	// Move the active tab to targetIndex, keeping focus on the moved tab.
	function moveTabToIndex(tabGroup: TabGroupConfig, targetIndex: number) {
		if (targetIndex === tabGroup.activeTabIndex) return;
		const [tab] = tabGroup.tabs.splice(tabGroup.activeTabIndex, 1);
		if (!tab) return;
		tabGroup.tabs.splice(targetIndex, 0, tab);
		tabGroup.activeTabIndex = targetIndex;
	}

	function firstTabGroup(node: NodeConfig = internalConfig!.root!): TabGroupConfig {
		if (nodeConfigType(node) === 'tabGroup') return node as TabGroupConfig;
		return firstTabGroup((node as SplitConfig).views[0]!);
	}

	function lastTabGroup(node: NodeConfig = internalConfig!.root!): TabGroupConfig {
		if (nodeConfigType(node) === 'tabGroup') return node as TabGroupConfig;
		const vs = (node as SplitConfig).views;
		return lastTabGroup(vs[vs.length - 1]!);
	}

	function moveActiveTabToTabGroup(source: TabGroupConfig, destination: TabGroupConfig) {
		if (source === destination) return;

		const sourceTab = source.tabs[source.activeTabIndex]!;

		source.tabs.splice(source.activeTabIndex, 1);
		source.activeTabIndex = Math.min(source.activeTabIndex, source.tabs.length - 1);
		simplifyTabGroup(source, nodeParentMap, internalConfig!);

		destination.activeTabIndex = destination.tabs.length;
		destination.tabs.push(sourceTab);
	}

	// Walk up the tree to find the nearest split on the target axis, then pick
	// the adjacent pane in the requested direction.
	function moveActiveTabToClosestTabGroup(tabGroup: TabGroupConfig, direction: Direction) {
		const directionAxis = direction === 'left' || direction === 'right' ? 'horizontal' : 'vertical';
		const isDirectionLeftOrUp = direction === 'left' || direction === 'up';

		const edgeTabGroup = (root: NodeConfig, direction: Direction): TabGroupConfig => {
			if (nodeConfigType(root) === 'tabGroup') return root as TabGroupConfig;
			const split = root as SplitConfig;
			const index = isDirectionLeftOrUp ? split.views.length - 1 : 0;
			return edgeTabGroup(split.views[index]!, direction);
		};

		const findClosestTabGroupAndMoveTab = (child: NodeConfig) => {
			const parentData = nodeParentMap.get(child);
			if (!parentData) return;

			if (parentData.parent.direction !== directionAxis) {
				return findClosestTabGroupAndMoveTab(parentData.parent);
			}

			const targetIndex = parentData.index + (isDirectionLeftOrUp ? -1 : 1);

			if (targetIndex < 0 || targetIndex >= parentData.parent.views.length) {
				return findClosestTabGroupAndMoveTab(parentData.parent);
			}

			moveActiveTabToTabGroup(
				tabGroup,
				edgeTabGroup(parentData.parent.views[targetIndex]!, direction)
			);
		};

		findClosestTabGroupAndMoveTab(tabGroup);
	}

	function paneMidpoint(parent: ParentEntry): number {
		return (
			((parent.parent.splitPoints[parent.index - 1] ?? 0) +
				(parent.parent.splitPoints[parent.index] ?? 1)) /
			2
		);
	}

	function canSplitTabGroup(tabGroup: TabGroupConfig, splitDirection: SplitConfig['direction']) {
		const parent = nodeParentMap.get(tabGroup);
		if (parent?.parent.direction === splitDirection) {
			return (
				((parent.parent.splitPoints[parent.index] ?? 1) -
					(parent.parent.splitPoints[parent.index - 1] ?? 0)) /
					2 >=
				(splitDirection === 'horizontal' ? minWidthRatio : minHeightRatio)
			);
		}

		const getNodeDepth = (node: NodeConfig, depth = 1): number => {
			const parent = nodeParentMap.get(node);
			if (!parent) return depth;
			return getNodeDepth(parent.parent, depth + 1);
		};

		return getNodeDepth(tabGroup) + 1 <= maxDepth;
	}

	function canDrop(tabGroup: TabGroupConfig, target: DropTarget) {
		if (tabGroup.locked) return false;
		if (dropTargetType(target) === 'tab') return true;
		return canSplitTabGroup(
			tabGroup,
			target.side === 'left' || target.side === 'right' ? 'horizontal' : 'vertical'
		);
	}

	function splitTabGroup(tabGroup: TabGroupConfig, direction: Direction) {
		if (tabGroup.tabs.length === 1) return;

		const tabToSplitOut = tabGroup.tabs[tabGroup.activeTabIndex]!;
		const oldActiveTabIndex = tabGroup.activeTabIndex;
		const splitDirection =
			direction === 'left' || direction === 'right' ? 'horizontal' : 'vertical';
		const newTabGroup: TabGroupConfig = { tabs: [tabToSplitOut], activeTabIndex: 0 };
		const parent = nodeParentMap.get(tabGroup);
		const isCurrentTabFirst = direction === 'left' || direction === 'up';
		const createsNestedSplit = !parent || parent.parent.direction !== splitDirection;

		if (!canSplitTabGroup(tabGroup, splitDirection)) return;

		tabGroup.tabs = tabGroup.tabs.filter((_, index) => index !== oldActiveTabIndex) as [
			Id,
			...Id[]
		];
		tabGroup.activeTabIndex = Math.min(oldActiveTabIndex, tabGroup.tabs.length - 1);

		if (createsNestedSplit) {
			const split: SplitConfig = {
				direction: splitDirection,
				views: isCurrentTabFirst ? [newTabGroup, tabGroup] : [tabGroup, newTabGroup],
				splitPoints: [0.5]
			};
			const tabgroupParent = nodeParentMap.get(tabGroup);
			if (tabgroupParent) {
				tabgroupParent.parent.views[tabgroupParent.index] = split;
			} else {
				internalConfig!.root = split;
			}
		} else {
			// Insert into the existing split rather than creating a new nested one
			const insertIndex = parent.index + (isCurrentTabFirst ? 0 : 1);
			parent.parent.views.splice(insertIndex, 0, newTabGroup);
			// Split the target pane in half
			parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent));
		}
		if (internalConfig?.root) ensureTabGroupIds(internalConfig.root);
		selectActiveView(tabToSplitOut);
	}

	function onHoverEnter(tabGroup: TabGroupConfig, target: DropTarget) {
		if (dragData) dragData.hover = { tabGroup, target };
	}

	function onHoverExit(tabGroup: TabGroupConfig) {
		if (dragData?.hover?.tabGroup === tabGroup) dragData.hover = null;
	}

	function onStartTabDrag(event: DragEvent, tabGroup: TabGroupConfig, tabIds: Id[]) {
		if (dragData) return;
		if (tabIds.length === 0) return;

		const activeTabId = tabGroup.tabs[tabGroup.activeTabIndex] ?? tabIds[0]!;
		const removeIndices = tabIds
			.map((id) => tabGroup.tabs.indexOf(id))
			.filter((index) => index !== -1)
			.sort((a, b) => b - a);

		if (removeIndices.length === 0) return;

		if (event.dataTransfer) {
			event.dataTransfer.effectAllowed = 'move';
			if (event.currentTarget instanceof HTMLElement) {
				event.dataTransfer.setDragImage(
					event.currentTarget,
					event.currentTarget.offsetWidth / 2,
					event.currentTarget.offsetHeight / 2
				);
			}
		}

		event.target!.addEventListener('dragend', onDrop, { once: true });
		window.addEventListener('dragend', onDrop, { once: true });
		window.addEventListener('drop', onDrop, { once: true });

		requestAnimationFrame(() => {
			dragData = {
				configBeforeDrag: cloneConfig(internalConfig!),
				tabIds: [...tabIds],
				activeTabId,
				hover: null
			};
			for (const index of removeIndices) {
				tabGroup.tabs.splice(index, 1);
			}
			simplifyTabGroup(tabGroup, nodeParentMap, internalConfig!);
			if (dragData) dragData.hover = null;
		});
	}

	function onDrop() {
		if (!dragData) return;

		const { tabIds, activeTabId, configBeforeDrag, hover } = dragData;
		dragData = null;

		if (hover && !hover.tabGroup.locked) {
			const { tabGroup, target } = hover;
			const activeTabIndex = Math.max(0, tabIds.indexOf(activeTabId));
			const movedTabs = tabIds as [Id, ...Id[]];

			if (target.tabIndex !== undefined) {
				const insertIndex = Math.min(Math.max(target.tabIndex, 0), tabGroup.tabs.length);
				tabGroup.tabs.splice(insertIndex, 0, ...tabIds);
				tabGroup.activeTabIndex = insertIndex + activeTabIndex;
				selectActiveView(tabIds[activeTabIndex]!);
			} else {
				const { side } = target;
				const splitDirection = side === 'left' || side === 'right' ? 'horizontal' : 'vertical';
				const isAfter = side === 'right' || side === 'bottom';
				const movedTabGroup: TabGroupConfig = { tabs: movedTabs, activeTabIndex };

				const parent = nodeParentMap.get(tabGroup);
				if (parent) {
					if (parent.parent.direction === splitDirection) {
						const insertIndex = parent.index + (isAfter ? 1 : 0);
						parent.parent.views.splice(insertIndex, 0, movedTabGroup);
						// Split the target pane in half
						parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent));
					} else {
						const newSplit: SplitConfig = {
							direction: splitDirection,
							views: isAfter ? [tabGroup, movedTabGroup] : [movedTabGroup, tabGroup],
							splitPoints: [0.5]
						};
						parent.parent.views[parent.index] = newSplit;
					}
				} else {
					internalConfig!.root = {
						direction: splitDirection,
						views: isAfter ? [tabGroup, movedTabGroup] : [movedTabGroup, tabGroup],
						splitPoints: [0.5]
					};
				}
				if (internalConfig?.root) ensureTabGroupIds(internalConfig.root);
				selectActiveView(activeTabId);
			}
		} else {
			internalConfig = configBeforeDrag;
		}
	}

	$effect(() => {
		if (!disableDragAndDrop) return;
		if (untrack(() => dragData)) onDrop();
	});

	$effect(() => {
		if (keyboardEnabled) return;
		if (untrack(() => dragData)) onDrop();
	});

	$effect(() => {
		if (!dragData) return;
		const end = () => onDrop();
		window.addEventListener('dragend', end);
		window.addEventListener('drop', end);
		return () => {
			window.removeEventListener('dragend', end);
			window.removeEventListener('drop', end);
		};
	});

	const POPOUT_BLOCKED_TIMEOUT_MS = 500;

	const popouts = new SvelteMap<Id, Popout>();
	// Maps view id → timestamp (ms) when the popout was first blocked by the browser.
	const pendingPopouts = new SvelteMap<Id, number>();
	let retryRafId: ReturnType<typeof requestAnimationFrame> | null = null;

	$effect(() => {
		if (!internalConfig) return;
		const wanted = new Set(internalConfig.popouts ?? []);

		// Close any popouts that are no longer in the config.
		for (const id of [...popouts.keys()]) {
			if (!wanted.has(id)) cleanupPopout(id, true);
		}

		// Drop pending entries for ids that are no longer wanted.
		for (const id of pendingPopouts.keys()) {
			if (!wanted.has(id)) pendingPopouts.delete(id);
		}

		// Open any new popouts.
		for (const id of wanted) {
			const view = views.get(id);
			if (view) openPopout(id, view);
		}

		if (pendingPopouts.size > 0 && retryRafId === null) {
			retryRafId = requestAnimationFrame(retryPendingPopouts);
		}
	});

	// Close all popout windows when the base window closes or the component is unmounted.
	function closeAllPopouts() {
		for (const id of [...popouts.keys()]) {
			cleanupPopout(id, true);
		}
	}

	function retryPendingPopouts() {
		const now = Date.now();
		for (const [id, since] of [...pendingPopouts.entries()]) {
			if (now - since >= POPOUT_BLOCKED_TIMEOUT_MS) {
				pendingPopouts.delete(id);
				handleBlockedPopout(id);
			} else {
				pendingPopouts.delete(id);
				const view = views.get(id);
				if (view) openPopout(id, view, since);
			}
		}
		retryRafId = pendingPopouts.size > 0 ? requestAnimationFrame(retryPendingPopouts) : null;
	}

	function handleBlockedPopout(id: Id) {
		if (!internalConfig) return;

		if (internalConfig.popouts) {
			const remaining = internalConfig.popouts.filter((p) => p !== id);
			internalConfig.popouts = remaining.length ? remaining : undefined;
		}

		if (onPopoutBlocked) {
			onPopoutBlocked(id);
		} else {
			if (internalConfig.root) {
				const target = lastTabGroup();
				target.tabs.push(id);
				target.activeTabIndex = target.tabs.length - 1;
			} else {
				internalConfig.root = { tabs: [id], activeTabIndex: 0 };
				ensureTabGroupIds(internalConfig.root);
			}
		}
	}

	onMount(() => {
		window.addEventListener('beforeunload', closeAllPopouts);
		window.addEventListener('pagehide', closeAllPopouts);
		// Capture phase so host shortcut handlers still see the cause of this event.
		window.addEventListener('keydown', noteKeyboardMotionCause, true);
		window.addEventListener('pointerdown', notePointerMotionCause, true);
		return () => {
			window.removeEventListener('beforeunload', closeAllPopouts);
			window.removeEventListener('pagehide', closeAllPopouts);
			window.removeEventListener('keydown', noteKeyboardMotionCause, true);
			window.removeEventListener('pointerdown', notePointerMotionCause, true);
			if (retryRafId !== null) cancelAnimationFrame(retryRafId);
			cleanupMotionAndDrag();
			closeAllPopouts();
		};
	});

	function cleanupPopout(id: Id, closeWindow: boolean) {
		const popout = popouts.get(id);
		if (!popout) return;

		popouts.delete(id);
		popout.window.removeEventListener('pagehide', popout.handleClose);
		popout.window.removeEventListener('beforeunload', popout.handleClose);

		void unmount(popout.mountedContent);

		if (closeWindow && !popout.window.closed) {
			popout.window.close();
		}
	}

	function openPopout(id: Id, view: View, blockedSince?: number) {
		if (popouts.has(id) || pendingPopouts.has(id)) return;

		const removePopoutFromConfig = (id: Id) => {
			if (!internalConfig?.popouts) return;
			const remaining = internalConfig.popouts.filter((p) => p !== id);
			internalConfig.popouts = remaining.length ? remaining : undefined;
		};

		const popoutWindow = window.open('', '_blank');
		if (!popoutWindow) {
			pendingPopouts.set(id, blockedSince ?? Date.now());
			return;
		}

		// Mirror host-page styles so Svelte components render correctly in the new window.
		for (const node of document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>(
			'link[rel~="stylesheet"], style'
		)) {
			const clone = node.cloneNode(true);
			if (node instanceof HTMLLinkElement && clone instanceof HTMLLinkElement) {
				clone.href = node.href;
			}
			popoutWindow.document.head.appendChild(clone);
		}

		const mountedContent = mount(HorizonPopoutContent, {
			target: popoutWindow.document.body,
			props: { popout: popoutWindow, title: view.title, view, baseClass }
		});

		const handleClose = () => {
			if (!popouts.has(id)) return;
			cleanupPopout(id, false);
			removePopoutFromConfig(id);
			onPopoutClose?.(id);
		};

		popouts.set(id, { window: popoutWindow, mountedContent, handleClose });
		popoutWindow.addEventListener('pagehide', handleClose);
		popoutWindow.addEventListener('beforeunload', handleClose);
	}

	function exitMaximized() {
		if (!internalConfig?.maximizedView) return;
		const next = cloneConfig(internalConfig);
		delete next.maximizedView;
		delete next.maximizeMode;
		internalConfig = next;
		config = cloneConfig(next);
	}

	const tabMaximized = $derived(
		internalConfig?.maximizedView && (internalConfig.maximizeMode ?? 'tab') === 'tab'
	);
	const paneMaximizedViewId = $derived(
		internalConfig?.maximizedView && internalConfig.maximizeMode === 'pane'
			? internalConfig.maximizedView
			: undefined
	);

	function handleWindowKeyDown(event: KeyboardEvent) {
		if (!keyboardEnabled) return;
		if (event.defaultPrevented) return;
		if (event.key === 'Escape' && pendingCloseGroup) {
			event.preventDefault();
			pendingCloseGroup = null;
			return;
		}
		if (event.key === 'Escape' && pointerDrag?.active) {
			event.preventDefault();
			cancelPointerDrag();
			return;
		}
		if (event.key === 'Escape' && internalConfig?.maximizedView && keyboardEnabled) {
			event.preventDefault();
			exitMaximized();
		}
	}

	// ── Direct Manipulation, Gliding Ghost, Reflow & Close-Group Dialog (ADR-0010) ──
	const CLOSE_GROUP_SKIP_KEY = 'hl-skip-close-group-confirm';
	const DRAG_THRESHOLD_PX = 4;

	let pointerDrag = $state<PointerDragState | null>(null);
	let ghostPos = $state<Rect | null>(null);
	let ghostRaf = 0;
	let ghostLastTs = 0;
	let pointerCleanup: (() => void) | null = null;

	let reflowTransforms = $state<Map<Id, string>>(new Map());
	let reflowRaf = 0;
	let reflowLastTs = 0;
	const livePaneSprings = new Map<Id, SpringRectState>();
	const liveViewSprings = new Map<Id, SpringRectState>();
	const enteringFadeStarts = new Map<Id, number>();
	let lastMotionCause: MotionCause = 'pointer';
	let lastSolvedTargets: { panes: Map<Id, Rect>; views: Map<Id, Rect> } | null = null;
	let lastMeasureKey = '';

	function noteKeyboardMotionCause() {
		lastMotionCause = 'keyboard';
	}

	function notePointerMotionCause() {
		lastMotionCause = 'pointer';
	}

	const shakingPanes = new SvelteSet<Id>();
	const shakeTimers = new Map<Id, ReturnType<typeof setTimeout>>();

	let pendingCloseGroup = $state<TabGroupConfig | null>(null);
	let dontShowCloseConfirm = $state(false);

	const draggingTabSet = $derived(
		pointerDrag?.active ? new Set<Id>(pointerDrag.tabIds) : new Set<Id>()
	);

	type RetiringGhost = {
		key: number;
		rect: Rect;
		tabs: { title: string; active: boolean }[];
		leaving: boolean;
	};

	let retiringGhosts = $state<RetiringGhost[]>([]);
	let retiringGhostSeq = 0;
	const retiringGhostTimers = new Map<number, ReturnType<typeof setTimeout>>();

	function removeRetiringGhost(key: number) {
		const timer = retiringGhostTimers.get(key);
		if (timer) {
			clearTimeout(timer);
			retiringGhostTimers.delete(key);
		}
		if (retiringGhosts.some((g) => g.key === key)) {
			retiringGhosts = retiringGhosts.filter((g) => g.key !== key);
		}
	}

	function snapshotRetiringCandidates(): Map<Id, Omit<RetiringGhost, 'key' | 'leaving'>> {
		const map = new Map<Id, Omit<RetiringGhost, 'key' | 'leaving'>>();
		for (const pane of solved.paneList) {
			map.set(pane.id, {
				rect: { x: pane.x, y: pane.y, w: pane.w, h: pane.h },
				tabs: pane.config.tabs.map((tid, idx) => ({
					title: views.get(tid)?.title ?? tid,
					active: idx === pane.config.activeTabIndex
				}))
			});
		}
		return map;
	}

	function spawnRetiringGhost(cand: Omit<RetiringGhost, 'key' | 'leaving'>) {
		if (cand.rect.w <= 0 || cand.rect.h <= 0) return;
		const key = ++retiringGhostSeq;
		retiringGhosts = [...retiringGhosts, { key, ...cand, leaving: false }];
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				retiringGhosts = retiringGhosts.map((g) => (g.key === key ? { ...g, leaving: true } : g));
			});
		});
		const timer = setTimeout(() => {
			removeRetiringGhost(key);
		}, RETIRE_DURATION_MS + GHOST_CLEANUP_GRACE_MS);
		retiringGhostTimers.set(key, timer);
	}

	function cleanupMotionAndDrag() {
		if (reflowRaf) {
			cancelAnimationFrame(reflowRaf);
			reflowRaf = 0;
		}
		livePaneSprings.clear();
		liveViewSprings.clear();
		enteringFadeStarts.clear();
		if (ghostRaf) {
			cancelAnimationFrame(ghostRaf);
			ghostRaf = 0;
		}
		for (const timer of shakeTimers.values()) clearTimeout(timer);
		shakeTimers.clear();
		for (const timer of retiringGhostTimers.values()) clearTimeout(timer);
		retiringGhostTimers.clear();
		if (pointerCleanup) {
			pointerCleanup();
			pointerCleanup = null;
		}
	}

	function triggerPaneShake(paneId: Id) {
		const prev = shakeTimers.get(paneId);
		if (prev) clearTimeout(prev);
		shakingPanes.add(paneId);
		shakeTimers.set(
			paneId,
			setTimeout(() => {
				shakingPanes.delete(paneId);
				shakeTimers.delete(paneId);
			}, 380)
		);
	}

	function tabBarHeightForPane(pane: PaneRect): number {
		if (hideTabBar) return 0;
		return paneTabBarHeight(pane.config, metrics.tabBarH);
	}

	function contentRectForActivePane(p: PaneRect): Rect {
		return contentRectForPane(p, {
			panePadding: surface === 'card' ? 0 : metrics.gap,
			borderWidth: 1,
			tabBarHeight: tabBarHeightForPane(p),
			headerGap: surface === 'card' ? 0 : metrics.gap,
			toolbarHeight: hasToolbarForActivePane(p) ? metrics.toolbarH : 0,
			contentInsetSide: surface === 'card' && cardContentInset ? metrics.cardGap : 0,
			contentInsetBottom: surface === 'card' && cardContentInset ? metrics.cardGap : 0
		});
	}

	function snapshotSolvedTargets(): { panes: Map<Id, Rect>; views: Map<Id, Rect> } {
		const panes = new Map<Id, Rect>();
		const viewsMap = new Map<Id, Rect>();
		for (const p of solved.paneList) {
			panes.set(p.id, { x: p.x, y: p.y, w: p.w, h: p.h });
			const activeId = p.config.tabs[p.config.activeTabIndex];
			if (activeId) {
				viewsMap.set(activeId, contentRectForActivePane(p));
			}
		}
		return { panes, views: viewsMap };
	}

	function stageMeasureKey(): string {
		return `${stageSize.width}x${stageSize.height}:${metrics.gap}:${metrics.tabBarH}:${metrics.toolbarH}:${metrics.cardGap}:${surface}:${hideTabBar ? 1 : 0}:${cardContentInset ? 1 : 0}`;
	}

	function startReflowAnimation(
		before: { panes: Map<Id, Rect>; views: Map<Id, Rect> },
		cause: 'pointer' | 'keyboard'
	) {
		const moveSpec = resolveAnimationLeaf('panesMove', motion, cause);
		const inSpec = resolveAnimationLeaf('panesIn', motion, cause);

		if ((!moveSpec.enabled && !inSpec.enabled) || !hasMeasuredStage) {
			if (reflowRaf) {
				cancelAnimationFrame(reflowRaf);
				reflowRaf = 0;
			}
			livePaneSprings.clear();
			liveViewSprings.clear();
			enteringFadeStarts.clear();
			reflowTransforms = new Map();
			return;
		}

		const now0 = performance.now();
		const activePaneIds = new Set<Id>();
		const activeViewIds = new Set<Id>();

		for (const pane of solved.paneList) {
			activePaneIds.add(pane.id);
			const prevPane = before.panes.get(pane.id);
			if (prevPane) {
				if (moveSpec.enabled && !livePaneSprings.has(pane.id)) {
					livePaneSprings.set(pane.id, createSpringRectState(prevPane));
				} else if (!moveSpec.enabled) {
					livePaneSprings.delete(pane.id);
				}
			} else if (inSpec.enabled && before.panes.size > 0) {
				const side = inferPaneEntrySide(pane, before.panes);
				const entryFrom = computePaneEntryFromRect(pane, side, inSpec.minRatio);
				livePaneSprings.set(pane.id, createSpringRectState(entryFrom));
				if (inSpec.style === 'slidefade') enteringFadeStarts.set(pane.id, now0);
			}

			const activeId = pane.config.tabs[pane.config.activeTabIndex];
			if (!activeId) continue;
			activeViewIds.add(activeId);
			const prevView = before.views.get(activeId);
			if (prevView) {
				if (moveSpec.enabled && !liveViewSprings.has(activeId)) {
					liveViewSprings.set(activeId, createSpringRectState(prevView));
				} else if (!moveSpec.enabled) {
					liveViewSprings.delete(activeId);
				}
			} else if (!prevPane && inSpec.enabled && before.panes.size > 0) {
				const side = inferPaneEntrySide(pane, before.panes);
				const toView = contentRectForActivePane(pane);
				const viewFrom = computePaneEntryFromRect(toView, side, inSpec.minRatio);
				liveViewSprings.set(activeId, createSpringRectState(viewFrom));
				if (inSpec.style === 'slidefade') enteringFadeStarts.set(activeId, now0);
			}
		}

		for (const id of [...livePaneSprings.keys()]) {
			if (!activePaneIds.has(id)) {
				livePaneSprings.delete(id);
				enteringFadeStarts.delete(id);
			}
		}
		for (const id of [...liveViewSprings.keys()]) {
			if (!activeViewIds.has(id)) {
				liveViewSprings.delete(id);
				enteringFadeStarts.delete(id);
			}
		}

		const springParams = springParamsForCurve(moveSpec.curve);
		const fadeDurMs = Math.max(90, Math.round(inSpec.durationMs * 0.65));

		const step = (now: number) => {
			const dt = reflowLastTs > 0 ? (now - reflowLastTs) / 1000 : 0.016;
			reflowLastTs = now;
			const next = new Map<Id, string>();

			for (const pane of solved.paneList) {
				const st = livePaneSprings.get(pane.id);
				const fadeStart = enteringFadeStarts.get(pane.id);
				let style = '';
				if (st) {
					const res = stepSpringRect(st, pane, dt, springParams);
					if (res.settled) {
						livePaneSprings.delete(pane.id);
					} else {
						livePaneSprings.set(pane.id, res.state);
						style += reflowTransformStyle(computeReflowTransform(res.rect, pane, 0));
					}
				}
				if (fadeStart !== undefined) {
					const op = Math.min(1, (now - fadeStart) / fadeDurMs);
					if (op >= 1) {
						enteringFadeStarts.delete(pane.id);
					} else {
						style += `opacity: ${op.toFixed(3)};`;
					}
				}
				if (style) next.set(pane.id, style);

				const activeId = pane.config.tabs[pane.config.activeTabIndex];
				if (!activeId) continue;
				const vst = liveViewSprings.get(activeId);
				const vFadeStart = enteringFadeStarts.get(activeId);
				let vStyle = '';
				if (vst) {
					const toView = contentRectForActivePane(pane);
					const vRes = stepSpringRect(vst, toView, dt, springParams);
					if (vRes.settled) {
						liveViewSprings.delete(activeId);
					} else {
						liveViewSprings.set(activeId, vRes.state);
						vStyle += reflowTransformStyle(computeReflowTransform(vRes.rect, toView, 0));
					}
				}
				if (vFadeStart !== undefined) {
					const op = Math.min(1, (now - vFadeStart) / fadeDurMs);
					if (op >= 1) {
						enteringFadeStarts.delete(activeId);
					} else {
						vStyle += `opacity: ${op.toFixed(3)};`;
					}
				}
				if (vStyle) next.set(activeId, vStyle);
			}

			if (next.size === 0 && livePaneSprings.size === 0 && liveViewSprings.size === 0) {
				reflowTransforms = new Map();
				reflowRaf = 0;
				reflowLastTs = 0;
				return;
			}
			reflowTransforms = next;
			reflowRaf = requestAnimationFrame(step);
		};

		if (!reflowRaf) {
			reflowLastTs = performance.now();
			reflowRaf = requestAnimationFrame(step);
		}
	}

	function stepGhost(now: number) {
		const target = pointerDrag?.active ? pointerDrag.hover?.ghostRect : null;
		if (!target) {
			ghostPos = null;
			ghostRaf = 0;
			return;
		}
		if (!ghostPos || motion !== 'full') {
			ghostPos = { ...target };
			ghostLastTs = now;
			ghostRaf = 0;
			return;
		}
		const dt = (now - ghostLastTs) / 1000;
		ghostLastTs = now;
		const res = lerpRect(ghostPos, target, dt, GHOST_LERP_SPEED, 0.35);
		ghostPos = res.rect;
		ghostRaf = res.settled ? 0 : requestAnimationFrame(stepGhost);
	}

	function updateGhostTarget(target: Rect | null) {
		if (!target) {
			ghostPos = null;
			if (ghostRaf) {
				cancelAnimationFrame(ghostRaf);
				ghostRaf = 0;
			}
			return;
		}
		if (!ghostPos || motion !== 'full') {
			ghostPos = { ...target };
			ghostLastTs = performance.now();
			return;
		}
		if (!ghostRaf) {
			ghostLastTs = performance.now();
			ghostRaf = requestAnimationFrame(stepGhost);
		}
	}

	function computePointerDropHover(
		drag: PointerDragState,
		clientX: number,
		clientY: number
	): PointerDropHover | null {
		if (!stageEl) return null;
		const stageRect = stageEl.getBoundingClientRect();
		const px = clientX - stageRect.left;
		const py = clientY - stageRect.top;
		const pad = surface === 'card' ? 0 : metrics.gap;

		return computeDropHover({
			panes: solved.paneList,
			point: { x: px, y: py },
			sourceTabGroup: drag.tabGroup,
			dragMode: drag.mode,
			dragTabCount: drag.tabIds.length,
			panePadding: pad,
			borderWidth: 1,
			tabBarHeight: hideTabBar ? 0 : metrics.tabBarH,
			gap: metrics.gap,
			minPaneW,
			minPaneH,
			canDropSide: (tabGroup, side) => canDrop(tabGroup, { side }),
			measureTabStrip: (pane) => {
				const tabsContainer = stageEl?.querySelector<HTMLElement>(
					`.${baseClass}-tabgroup[data-pane-id="${pane.id}"] .${baseClass}-tabgroup__tabs`
				);
				if (!tabsContainer) return null;

				// Edge auto-scroll when dragging near left/right edge of an overflowing strip.
				const tcRect = tabsContainer.getBoundingClientRect();
				if (tabsContainer.scrollWidth > tabsContainer.clientWidth + 1) {
					if (clientX - tcRect.left < 32) tabsContainer.scrollLeft -= 10;
					else if (tcRect.right - clientX < 32) tabsContainer.scrollLeft += 10;
				}

				const tabEls = Array.from(
					tabsContainer.querySelectorAll<HTMLElement>(`.${baseClass}-tabgroup__tab`)
				);
				const tabRects: Rect[] = tabEls.map((el) => {
					const tr = el.getBoundingClientRect();
					return {
						x: tr.left - stageRect.left,
						y: tr.top - stageRect.top,
						w: tr.width,
						h: tr.height
					};
				});
				return {
					stripRect: {
						x: tcRect.left - stageRect.left,
						y: tcRect.top - stageRect.top,
						w: tcRect.width,
						h: tcRect.height
					},
					tabRects
				};
			}
		});
	}

	function cancelPointerDrag() {
		const drag = pointerDrag;
		pointerDrag = null;
		updateGhostTarget(null);
		if (pointerCleanup) {
			pointerCleanup();
			pointerCleanup = null;
		}
		if (drag && stageEl?.hasPointerCapture(drag.pointerId)) {
			try {
				stageEl.releasePointerCapture(drag.pointerId);
			} catch {
				// Ignore already-released capture.
			}
		}
	}

	function commitPointerDrop(drag: PointerDragState) {
		const hover = drag.hover;
		if (!hover || !internalConfig?.root) return;
		if (hover.blocked) {
			triggerPaneShake(hover.pane.id);
			return;
		}

		const res = commitDropHover({
			config: internalConfig,
			source: drag.tabGroup,
			hover,
			tabIds: drag.tabIds,
			activeTabId: drag.activeTabId
		});
		if (res.blocked) {
			triggerPaneShake(hover.pane.id);
			return;
		}
		if (!res.committed) return;
		if (res.activeViewId) {
			selectActiveView(res.activeViewId);
		}
	}

	function handlePointerTabDragStart(
		event: PointerEvent,
		tabGroup: TabGroupConfig,
		tabIds: Id[],
		mode: 'tab' | 'group',
		targetEl: HTMLElement
	) {
		if (disableDragAndDrop || tabGroup.locked || tabIds.length === 0 || pointerDrag) return;
		if (pointerCleanup) {
			pointerCleanup();
			pointerCleanup = null;
		}
		const rect = targetEl.getBoundingClientRect();
		const activeTabId = tabGroup.tabs[tabGroup.activeTabIndex] ?? tabIds[0]!;
		const sourcePaneId = (tabGroup.id ?? '') as Id;
		const pointerId = event.pointerId;

		const state: PointerDragState = {
			pointerId,
			mode,
			tabGroup,
			sourcePaneId,
			tabIds: [...tabIds],
			activeTabId,
			startX: event.clientX,
			startY: event.clientY,
			clientX: event.clientX,
			clientY: event.clientY,
			grabOffsetX: event.clientX - rect.left,
			grabOffsetY: event.clientY - rect.top,
			grabWidth: Math.max(48, rect.width),
			grabHeight: Math.max(24, rect.height),
			active: false,
			hover: null
		};
		pointerDrag = state;

		const onMove = (ev: PointerEvent) => {
			if (!pointerDrag || ev.pointerId !== pointerId) return;
			const dx = ev.clientX - pointerDrag.startX;
			const dy = ev.clientY - pointerDrag.startY;
			if (!pointerDrag.active) {
				if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
				pointerDrag.active = true;
				try {
					stageEl?.setPointerCapture(pointerId);
				} catch {
					// Pointer capture optional if unavailable.
				}
			}
			pointerDrag.clientX = ev.clientX;
			pointerDrag.clientY = ev.clientY;
			const hover = computePointerDropHover(pointerDrag, ev.clientX, ev.clientY);
			pointerDrag.hover = hover;
			updateGhostTarget(hover ? hover.ghostRect : null);
		};

		const onUp = (ev: PointerEvent) => {
			if (!pointerDrag || ev.pointerId !== pointerId) return;
			const finalDrag = pointerDrag;
			cancelPointerDrag();
			if (finalDrag.active) {
				commitPointerDrop(finalDrag);
			}
		};

		const onCancel = (ev: PointerEvent) => {
			if (!pointerDrag || ev.pointerId !== pointerId) return;
			cancelPointerDrag();
		};

		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onCancel);
		pointerCleanup = () => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', onUp);
			window.removeEventListener('pointercancel', onCancel);
		};
	}

	function shouldSkipCloseGroupConfirm(): boolean {
		if (typeof window === 'undefined') return false;
		try {
			return window.localStorage.getItem(CLOSE_GROUP_SKIP_KEY) === 'true';
		} catch {
			return false;
		}
	}

	async function commitWithRetiringDiff(action: () => void, cause: MotionCause) {
		const outSpec = resolveAnimationLeaf('panesOut', motion, cause);
		if (!outSpec.enabled || !hasMeasuredStage) {
			action();
			return;
		}
		const candidates = snapshotRetiringCandidates();
		action();
		await tick();
		const survivingIds = new Set(solved.paneList.map((p) => p.id));
		for (const [paneId, cand] of candidates) {
			if (!survivingIds.has(paneId)) {
				spawnRetiringGhost(cand);
			}
		}
	}

	function handleFlatCloseTab(viewId: Id, cause: MotionCause = 'pointer') {
		if (!onCloseTab) return;
		void commitWithRetiringDiff(() => onCloseTab(viewId), cause);
	}

	function executeCloseGroup(tabGroup: TabGroupConfig) {
		if (!onCloseGroup) return;
		void commitWithRetiringDiff(() => onCloseGroup(tabGroup), 'pointer');
	}

	function requestCloseGroup(tabGroup: TabGroupConfig) {
		if (!onCloseGroup) return;
		if (tabGroup.tabs.length <= 1 || shouldSkipCloseGroupConfirm()) {
			executeCloseGroup(tabGroup);
			return;
		}
		dontShowCloseConfirm = false;
		pendingCloseGroup = tabGroup;
	}

	function confirmCloseGroup() {
		const target = pendingCloseGroup;
		if (!target) return;
		if (dontShowCloseConfirm && typeof window !== 'undefined') {
			try {
				window.localStorage.setItem(CLOSE_GROUP_SKIP_KEY, 'true');
			} catch {
				// Ignore storage failures.
			}
		}
		pendingCloseGroup = null;
		executeCloseGroup(target);
	}

	// ── Flat keyed 3-layer stage (ADR-0009) ──
	const layoutUid = $props.id();
	let stageEl = $state<HTMLElement | null>(null);
	let stageSize = $state({ width: 0, height: 0 });
	let metrics = $state({ gap: 6, tabBarH: 28, toolbarH: 28, cardGap: 6 });
	let hoveredPaneId = $state<Id | null>(null);
	let activeResizerId = $state<string | null>(null);

	function readCssPx(style: CSSStyleDeclaration, prop: string, fallback: number): number {
		const raw = style.getPropertyValue(prop).trim();
		if (!raw) return fallback;
		const parsed = parseFloat(raw);
		return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
	}

	$effect(() => {
		const el = stageEl;
		void surface;
		void hideTabBar;
		void cardContentInset;
		if (!el) return;

		const measureStage = () => {
			const w = el.clientWidth;
			const h = el.clientHeight;
			if (w !== stageSize.width || h !== stageSize.height) {
				stageSize = { width: w, height: h };
			}
			const cs = getComputedStyle(el);
			const gap = readCssPx(cs, '--hl-pane-gap', 6);
			const tabBarH = readCssPx(cs, '--hl-tab-bar-h', readCssPx(cs, '--hl-tab-h', 28));
			const toolbarH = readCssPx(cs, '--hl-toolbar-h', 28);
			const cardGap = readCssPx(cs, '--hl-card-gap', gap);
			if (
				gap !== metrics.gap ||
				tabBarH !== metrics.tabBarH ||
				toolbarH !== metrics.toolbarH ||
				cardGap !== metrics.cardGap
			) {
				metrics = { gap, tabBarH, toolbarH, cardGap };
			}
		};

		measureStage();
		const ro = new ResizeObserver(measureStage);
		ro.observe(el);
		return () => ro.disconnect();
	});

	function findMaximizedPaneNode(node: NodeConfig, viewId: Id): TabGroupConfig | null {
		if (nodeConfigType(node) === 'tabGroup') {
			return nodeContainsViewId(node, viewId, groupLayouts) ? (node as TabGroupConfig) : null;
		}
		for (const child of (node as SplitConfig).views) {
			const found = findMaximizedPaneNode(child, viewId);
			if (found) return found;
		}
		return null;
	}

	const effectiveRoot = $derived.by(() => {
		const root = internalConfig?.root;
		if (!root) return undefined;
		if (paneMaximizedViewId) {
			return findMaximizedPaneNode(root, paneMaximizedViewId) ?? root;
		}
		return root;
	});

	const hasMeasuredStage = $derived(stageSize.width > 0 && stageSize.height > 0);

	const solved = $derived(
		computeLayoutRects(effectiveRoot, hasMeasuredStage ? stageSize : { width: 100, height: 100 }, {
			gap: hasMeasuredStage ? metrics.gap : 0,
			outerPadding: 0,
			minWidthRatio,
			minHeightRatio,
			minPaneW,
			minPaneH
		})
	);

	// Start pane Move/In from solved-rect diffs so host splits, menu splits,
	// keyboard splits, drops, and closes share one animation path (ADR-0010).
	$effect.pre(() => {
		const paneList = solved.paneList;
		for (const pane of paneList) {
			void pane.id;
			void pane.x;
			void pane.y;
			void pane.w;
			void pane.h;
			void pane.config.activeTabIndex;
		}
		void stageSize.width;
		void stageSize.height;
		void metrics.gap;
		void metrics.tabBarH;
		void metrics.toolbarH;
		void metrics.cardGap;
		void surface;
		void hideTabBar;
		void cardContentInset;
		void hasMeasuredStage;
		void motion;

		untrack(() => {
			if (!hasMeasuredStage) {
				lastSolvedTargets = null;
				lastMeasureKey = '';
				return;
			}

			const next = snapshotSolvedTargets();
			const measureKey = stageMeasureKey();
			const skipMotion =
				activeResizerId !== null || Boolean(dragData) || Boolean(pointerDrag?.active);

			if (!lastSolvedTargets || lastMeasureKey !== measureKey || skipMotion) {
				lastSolvedTargets = next;
				lastMeasureKey = measureKey;
				if (activeResizerId !== null) {
					if (reflowRaf) {
						cancelAnimationFrame(reflowRaf);
						reflowRaf = 0;
					}
					livePaneSprings.clear();
					liveViewSprings.clear();
					enteringFadeStarts.clear();
					reflowTransforms = new Map();
				}
				return;
			}

			const before = lastSolvedTargets;
			lastSolvedTargets = next;
			lastMeasureKey = measureKey;
			if (!layoutPaneRectsChanged(before.panes, next.panes)) return;
			startReflowAnimation(before, lastMotionCause);
		});
	});

	function rectToStyle(r: { x: number; y: number; w: number; h: number }): string {
		if (hasMeasuredStage) {
			return `left: ${r.x}px; top: ${r.y}px; width: ${r.w}px; height: ${r.h}px;`;
		}
		return `left: ${r.x}%; top: ${r.y}%; width: ${r.w}%; height: ${r.h}%;`;
	}

	function collectAllTabIds(node: NodeConfig | undefined, out: Id[]) {
		if (!node) return;
		if (nodeConfigType(node) === 'tabGroup') {
			for (const id of (node as TabGroupConfig).tabs) out.push(id);
			return;
		}
		for (const child of (node as SplitConfig).views) collectAllTabIds(child, out);
	}

	function computeNodeDepth(node: NodeConfig, depth = 1): number {
		const parent = nodeParentMap.get(node);
		if (!parent) return depth;
		return computeNodeDepth(parent.parent, depth + 1);
	}

	const viewOwnerMap = $derived.by(() => {
		const map = new Map<Id, { pane: PaneRect; tabIndex: number; isActive: boolean }>();
		for (const pane of solved.paneList) {
			for (let i = 0; i < pane.config.tabs.length; i++) {
				const vid = pane.config.tabs[i]!;
				map.set(vid, {
					pane,
					tabIndex: i,
					isActive: i === pane.config.activeTabIndex
				});
			}
		}
		return map;
	});

	const visitedViews = new SvelteSet<Id>();
	$effect(() => {
		for (const pane of solved.paneList) {
			const activeId = pane.config.tabs[pane.config.activeTabIndex];
			if (activeId) visitedViews.add(activeId);
		}
		if (tabMaximized && internalConfig?.maximizedView) {
			visitedViews.add(internalConfig.maximizedView);
		}
		const live = new Set<Id>();
		const allTabs: Id[] = [];
		collectAllTabIds(internalConfig?.root, allTabs);
		for (const id of allTabs) live.add(id);
		if (dragData) {
			for (const id of dragData.tabIds) live.add(id);
		}
		if (internalConfig?.maximizedView) live.add(internalConfig.maximizedView);
		for (const id of visitedViews) {
			if (!live.has(id)) visitedViews.delete(id);
		}
	});

	const mountedViewIds = $derived.by(() => {
		const ordered: Id[] = [];
		const seen = new Set<Id>();
		const candidates: Id[] = [];
		collectAllTabIds(internalConfig?.root, candidates);
		if (dragData) {
			for (const id of dragData.tabIds) candidates.push(id);
		}
		if (internalConfig?.maximizedView) candidates.push(internalConfig.maximizedView);

		for (const vid of candidates) {
			if (seen.has(vid)) continue;
			const owner = viewOwnerMap.get(vid);
			const isActiveInPane = Boolean(owner && owner.isActive);
			const isMaxTab = Boolean(tabMaximized && internalConfig?.maximizedView === vid);
			const isDragged = Boolean(dragData && dragData.tabIds.includes(vid));
			const isKeptAlive = Boolean(keepAlive && visitedViews.has(vid));
			if (isActiveInPane || isMaxTab || isDragged || isKeptAlive) {
				seen.add(vid);
				ordered.push(vid);
			}
		}
		return ordered;
	});

	const mountedViewSet = $derived(new Set(mountedViewIds));

	function hasToolbarForActivePane(pane: PaneRect): boolean {
		if (!paneToolbar && !toolbarStart && !toolbarEnd) return false;
		const activeId = pane.config.tabs[pane.config.activeTabIndex];
		if (!activeId) return false;
		return views.get(activeId)?.hideToolbar !== true;
	}

	function dragBodyRectForPane(pane: PaneRect): { x: number; y: number; w: number; h: number } {
		const pad = surface === 'card' ? 0 : metrics.gap;
		const tabOffset = hideTabBar || !isPaneGrouped(pane.config) ? 0 : 1 + pad + metrics.tabBarH;
		return {
			x: pane.x,
			y: pane.y + tabOffset,
			w: pane.w,
			h: Math.max(0, pane.h - tabOffset)
		};
	}

	function handleFlatDragOver(event: DragEvent, tabGroup: TabGroupConfig, target: DropTarget) {
		event.preventDefault();
		event.stopPropagation();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
		if (dragData && canDrop(tabGroup, target)) {
			onHoverEnter(tabGroup, target);
		} else {
			onHoverExit(tabGroup);
		}
	}

	function handleFlatDragLeave(event: DragEvent, tabGroup: TabGroupConfig) {
		event.preventDefault();
		event.stopPropagation();
		onHoverExit(tabGroup);
	}

	function startFlatResize(event: PointerEvent, rz: ResizerRect) {
		event.preventDefault();
		event.stopPropagation();
		if (disableResizeSplits || !stageEl) return;

		const captureRoot = stageEl;
		const pointerId = event.pointerId;
		captureRoot.setPointerCapture(pointerId);
		activeResizerId = rz.id;

		const isHoriz = rz.direction === 'horizontal';
		const split = rz.split;
		const index = rz.index;
		const gap = metrics.gap;
		const initialRatio = split.splitPoints[index]!;
		const stageRect = captureRoot.getBoundingClientRect();

		function move(ev: PointerEvent) {
			const posInStage = isHoriz ? ev.clientX - stageRect.left : ev.clientY - stageRect.top;
			const clamped = pointerToSplitRatio(rz, posInStage, gap);
			if (clamped !== split.splitPoints[index]) split.splitPoints[index] = clamped;
		}

		function stop(ev: PointerEvent) {
			activeResizerId = null;
			if (captureRoot.hasPointerCapture(ev.pointerId)) {
				captureRoot.releasePointerCapture(ev.pointerId);
			}
			captureRoot.removeEventListener('pointermove', move);
			captureRoot.removeEventListener('pointerup', stop);
			captureRoot.removeEventListener('pointercancel', stop);
			const finalRatio = split.splitPoints[index]!;
			if (finalRatio !== initialRatio) {
				onResizeCommit?.(split, index, finalRatio);
			}
		}

		captureRoot.addEventListener('pointermove', move);
		captureRoot.addEventListener('pointerup', stop);
		captureRoot.addEventListener('pointercancel', stop);
	}

	function equalizeFlatResizer(rz: ResizerRect) {
		if (disableResizeSplits) return;
		const clamped = equalizeSplitRatio(rz);
		if (clamped !== rz.split.splitPoints[rz.index]) {
			rz.split.splitPoints[rz.index] = clamped;
			onResizeCommit?.(rz.split, rz.index, clamped);
		}
	}

	function handleResizerKeyDown(event: KeyboardEvent, rz: ResizerRect) {
		const modifier = getModifier(event);
		for (const control of keyboardControls.splitControls ?? []) {
			for (const shortcut of control.shortcuts) {
				if (modifier === (shortcut.modifier ?? null) && event.key === shortcut.key) {
					event.preventDefault();
					event.stopPropagation();
					const before = rz.split.splitPoints[rz.index]!;
					control.action({ config: rz.split, index: rz.index }, event);
					// Ensure recursive pixel-aware bounds are respected after keyboard step.
					const after = rz.split.splitPoints[rz.index]!;
					if (after !== before) {
						moveSplit(rz.split, rz.index, after, { min: rz.minRatio, max: rz.maxRatio });
					}
					return;
				}
			}
		}
	}
</script>

<svelte:window onkeydown={handleWindowKeyDown} />

<div
	class={baseClass}
	data-surface={surface}
	data-hl-card-content-inset={surface === 'card' && cardContentInset ? 'true' : undefined}
	data-hl-inset-hierarchy={insetHierarchy ? 'true' : undefined}
	data-motion={motion}
	data-dim-unhovered={shouldDimOtherPanes ? 'true' : undefined}
	data-pane-focus-chrome={paneFocusChrome ? 'true' : undefined}
	data-dragging={dragData !== null || pointerDrag?.active ? 'true' : undefined}
	data-status-bar={statusBar ? 'true' : undefined}
	data-full-width-tabs={fullWidthTabs ? 'true' : undefined}
	data-collapse-inactive-tabs={collapseInactiveTabs ? 'true' : undefined}
>
	{#if internalConfig}
		<div class="{baseClass}__content">
			<div
				bind:this={stageEl}
				class="{baseClass}__stage"
				role="presentation"
				data-hl-has-hover={hoveredPaneId !== null ? 'true' : undefined}
				onpointerleave={() => (hoveredPaneId = null)}
			>
				<!-- Layer 0: Chrome-only retiring pane fade-out ghosts (TRL-20, behind #pane-layer / #view-layer) -->
				{#if retiringGhosts.length > 0}
					<div class="{baseClass}__ghost-layer" aria-hidden="true" inert>
						{#each retiringGhosts as ghost (ghost.key)}
							<div
								class="{baseClass}__retiring-ghost"
								data-leaving={ghost.leaving ? 'true' : undefined}
								style={rectToStyle(ghost.rect)}
								ontransitionend={(event) => {
									if (event.target === event.currentTarget && event.propertyName === 'opacity') {
										removeRetiringGhost(ghost.key);
									}
								}}
							>
								{#if !hideTabBar}
									<div class="{baseClass}__retiring-tabs">
										{#each ghost.tabs as gtab, gi (gi)}
											<span
												class="{baseClass}__retiring-tab"
												data-active={gtab.active ? 'true' : undefined}
											>
												{gtab.title}
											</span>
										{/each}
									</div>
								{/if}
								<div class="{baseClass}__retiring-body"></div>
							</div>
						{/each}
					</div>
				{/if}

				<!-- Layer 1: Flat keyed pane chrome (L2 cards, tab bars, L3 content backdrops) -->
				<div class="{baseClass}__pane-layer">
					{#if tabMaximized && internalConfig.maximizedView}
						{@const maxView = views.get(internalConfig.maximizedView)}
						<div
							class="{baseClass}__maximized-frame {baseClass}__content--maximized"
							aria-label={maxView?.title}
						>
							<div class="{baseClass}__toolbar {baseClass}__toolbar--maximized">
								{#if paneToolbar}
									{@render paneToolbar(internalConfig.maximizedView)}
								{:else}
									{#if maxView?.icon}
										<span class="{baseClass}__tab-icon" aria-hidden="true">
											{@render maxView.icon()}
										</span>
									{/if}
									<span class="{baseClass}__tab-title"
										>{maxView?.title ?? internalConfig.maximizedView}</span
									>
								{/if}
								<button
									type="button"
									class="{baseClass}__maximized-exit"
									onclick={exitMaximized}
									title="Exit tab fullscreen (Esc)"
									aria-label="Exit tab fullscreen"
								>
									<ZedExpandIcon expanded />
								</button>
							</div>
						</div>
					{:else}
						{#each solved.paneList as pane (pane.id)}
							{@const paneFocused = tabGroupContainsActiveView(
								pane.config,
								activeView,
								groupLayouts
							)}
							<HorizonTabGroup
								config={pane.config}
								paneId={pane.id}
								{layoutUid}
								renderContent={false}
								renderDropZones={false}
								mountedViewIds={mountedViewSet}
								paneStyle={`${rectToStyle(pane)}${reflowTransforms.get(pane.id) ?? ''}`}
								paneHovered={hoveredPaneId === pane.id}
								onPaneHover={(id) => (hoveredPaneId = id ?? null)}
								onPointerTabDragStart={disableDragAndDrop ? undefined : handlePointerTabDragStart}
								draggingTabIds={draggingTabSet}
								onCloseGroup={onCloseGroup ? requestCloseGroup : undefined}
								paneShaking={shakingPanes.has(pane.id)}
								{views}
								disableDrag={disableDragAndDrop}
								isDragging={dragData !== null || Boolean(pointerDrag?.active)}
								{onStartTabDrag}
								{onHoverEnter}
								{onHoverExit}
								{canDrop}
								remainingDepth={Math.max(0, maxDepth - computeNodeDepth(pane.config))}
								{hideTabBar}
								controls={tabgroupControls}
								{activeTabControls}
								keyboardControls={keyboardControls.tabGroupControls ?? []}
								baseClass={`${baseClass}-tabgroup`}
								{onAddTab}
								{paneToolbar}
								{keepAlive}
								{tabCycleButtons}
								{singleTabFullWidth}
								{collapseInactiveTabs}
								{onRenameTab}
								{toolbarStart}
								{toolbarEnd}
								onCloseTab={onCloseTab ? handleFlatCloseTab : undefined}
								onActivate={activateGroup}
								onCycleTab={handleCycleTab}
								{paneFocused}
								{motion}
								{inlinePaneChrome}
							></HorizonTabGroup>
						{/each}
					{/if}
				</div>

				<!-- Layer 2: Flat keyed mounted view hosts (survive splits & cross-pane moves) -->
				<div class="{baseClass}__view-layer">
					{#each mountedViewIds as viewId (viewId)}
						{@const view = views.get(viewId)}
						{@const owner = viewOwnerMap.get(viewId)}
						{@const isMaxView = Boolean(tabMaximized && viewId === internalConfig.maximizedView)}
						{@const isVisible = tabMaximized ? isMaxView : Boolean(owner && owner.isActive)}
						{@const ownerFocused = owner
							? tabGroupContainsActiveView(owner.pane.config, activeView, groupLayouts)
							: false}
						{@const baseHostRect = isMaxView
							? {
									x: hasMeasuredStage ? 1 : 0,
									y: hasMeasuredStage ? metrics.toolbarH + 1 : 0,
									w: Math.max(
										0,
										(hasMeasuredStage ? stageSize.width : 100) - (hasMeasuredStage ? 2 : 0)
									),
									h: Math.max(
										0,
										(hasMeasuredStage ? stageSize.height : 100) -
											(hasMeasuredStage ? metrics.toolbarH + 2 : 0)
									)
								}
							: owner
								? contentRectForPane(owner.pane, {
										panePadding: surface === 'card' ? 0 : metrics.gap,
										borderWidth: 1,
										tabBarHeight: owner
											? tabBarHeightForPane(owner.pane)
											: hideTabBar
												? 0
												: metrics.tabBarH,
										headerGap: surface === 'card' ? 0 : metrics.gap,
										toolbarHeight: hasToolbarForActivePane(owner.pane) ? metrics.toolbarH : 0,
										contentInsetSide: surface === 'card' && cardContentInset ? metrics.cardGap : 0,
										contentInsetBottom: surface === 'card' && cardContentInset ? metrics.cardGap : 0
									})
								: { x: 0, y: 0, w: 0, h: 0 }}
						{@const hostRect =
							!isMaxView && owner && !view?.isGroup && hasMeasuredStage
								? {
										x: baseHostRect.x + 1,
										y: baseHostRect.y + 1,
										w: Math.max(0, baseHostRect.w - 2),
										h: Math.max(0, baseHostRect.h - 2)
									}
								: baseHostRect}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div
							id={!tabMaximized && owner
								? `${layoutUid}-${owner.pane.id}-panel-${owner.tabIndex}`
								: undefined}
							role="tabpanel"
							aria-labelledby={!tabMaximized && owner
								? `${layoutUid}-${owner.pane.id}-tab-${owner.tabIndex}`
								: undefined}
							class="{baseClass}__view-host {baseClass}-tabgroup__content{isVisible
								? ''
								: ` ${baseClass}-tabgroup__content--hidden`}"
							data-view-id={viewId}
							data-pane-id={owner?.pane.id}
							data-hl-pane-focused={ownerFocused || isMaxView ? '' : undefined}
							data-hl-pane-hovered={owner && hoveredPaneId === owner.pane.id ? 'true' : undefined}
							data-hl-group-view={view?.isGroup ? '' : undefined}
							style={isVisible
								? `${rectToStyle(hostRect)}${reflowTransforms.get(viewId) ?? ''}`
								: 'display: none !important;'}
							aria-hidden={isVisible ? undefined : 'true'}
							onpointerenter={() => {
								if (owner) {
									hoveredPaneId = owner.pane.id;
									activateGroup(owner.pane.config);
								}
							}}
							onfocusin={() => {
								if (owner) activateGroup(owner.pane.config);
							}}
						>
							{#if view}
								{@render view.snippet()}
							{/if}
						</div>
					{/each}
				</div>

				<!-- Layer 3: Flat keyed split resizers (invisible at rest, capture on stageEl) -->
				{#if !tabMaximized && !paneMaximizedViewId}
					<div class="{baseClass}__resizer-layer">
						{#each solved.resizers as rz (rz.id)}
							{@const isActive = activeResizerId === rz.id}
							<div
								class="{baseClass}-split__resizer {baseClass}-split__resizer--{rz.direction}{isActive
									? ` ${baseClass}-split__resizer--active`
									: ''}"
								style={rectToStyle(rz)}
							>
								<span
									class="{baseClass}-split__resizer-handle {baseClass}-split__resizer-handle--{rz.direction}{isActive
										? ` ${baseClass}-split__resizer-handle--active`
										: ''}"
									role="slider"
									tabindex={0}
									aria-label="Resize pane {rz.index + 1}"
									aria-orientation={rz.direction}
									aria-valuemin={formatRatioForAria(rz.minRatio)}
									aria-valuemax={formatRatioForAria(rz.maxRatio)}
									aria-valuenow={formatRatioForAria(rz.ratio)}
									aria-valuetext={formatRatio(rz.ratio)}
									onpointerdown={(event) => startFlatResize(event, rz)}
									ondblclick={() => equalizeFlatResizer(rz)}
									onfocus={() => {
										if (!disableResizeSplits) activeResizerId = rz.id;
									}}
									onblur={() => {
										if (activeResizerId === rz.id) activeResizerId = null;
									}}
									onkeydown={(event) => handleResizerKeyDown(event, rz)}
								></span>
							</div>

							{#if showSplitRatio}
								<div
									class="{baseClass}-split__ratio {baseClass}-split__ratio--{rz.direction}{isActive
										? ` ${baseClass}-split__ratio--active`
										: ''}"
									style={hasMeasuredStage
										? `left: ${rz.x + rz.w / 2}px; top: ${rz.y + rz.h / 2}px;`
										: `left: ${rz.x + rz.w / 2}%; top: ${rz.y + rz.h / 2}%;`}
								>
									{formatRatio(rz.ratio)}
								</div>
							{/if}
						{/each}
					</div>
				{/if}

				<!-- Gliding Drop Ghost (ADR-0010) -->
				{#if pointerDrag?.active && pointerDrag.hover && ghostPos}
					<div
						class="{baseClass}__drop-ghost{pointerDrag.hover.blocked
							? ` ${baseClass}__drop-ghost--blocked`
							: ''}{pointerDrag.hover.kind === 'tabbar' ? ` ${baseClass}__drop-ghost--slot` : ''}"
						style={rectToStyle(ghostPos)}
						aria-hidden="true"
					></div>
				{/if}

				<!-- Drag Overlay Layer: rendered above #view-layer only while HTML5 dragging -->
				{#if dragData !== null && !disableDragAndDrop && !tabMaximized}
					<div class="{baseClass}__drag-layer">
						{#each solved.paneList as pane (pane.id)}
							{@const bodyRect = dragBodyRectForPane(pane)}
							<div class="{baseClass}__drag-pane" style={rectToStyle(bodyRect)}>
								<div class="{baseClass}-tabgroup__drop-zones">
									{#each ['top', 'right', 'bottom', 'left'] as side (side)}
										<div
											class="{baseClass}-tabgroup__drop-zone {baseClass}-tabgroup__drop-zone--{side}"
											role="region"
											ondragenter={(event) =>
												handleFlatDragOver(event, pane.config, { side: side as DropSide })}
											ondragover={(event) =>
												handleFlatDragOver(event, pane.config, { side: side as DropSide })}
											ondragleave={(event) => handleFlatDragLeave(event, pane.config)}
										></div>
									{/each}
								</div>
								{#if dragData.hover?.tabGroup === pane.config && dragData.hover.target.side}
									<div
										class="{baseClass}-tabgroup__drop-hint {baseClass}-tabgroup__drop-hint--{dragData
											.hover.target.side}"
									></div>
								{/if}
							</div>
						{/each}
					</div>
				{/if}
			</div>
		</div>
	{/if}
	{#if pointerDrag?.active}
		{@const dragView = views.get(pointerDrag.activeTabId)}
		<div
			class="{baseClass}__drag-chip"
			style="left: {pointerDrag.clientX - pointerDrag.grabOffsetX}px; top: {pointerDrag.clientY -
				pointerDrag.grabOffsetY}px; width: {pointerDrag.grabWidth}px;"
			aria-hidden="true"
		>
			{#if pointerDrag.mode === 'group'}
				<span class="{baseClass}__tab-title">Group · {pointerDrag.tabIds.length} tabs</span>
			{:else}
				{#if dragView?.icon}
					<span class="{baseClass}__tab-icon">{@render dragView.icon()}</span>
				{/if}
				<span class="{baseClass}__tab-title">{dragView?.title ?? pointerDrag.activeTabId}</span>
			{/if}
		</div>
	{/if}

	{#if pendingCloseGroup}
		<div
			class="{baseClass}__dialog-backdrop"
			role="presentation"
			onclick={() => (pendingCloseGroup = null)}
		>
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<div
				class="{baseClass}__dialog"
				role="alertdialog"
				tabindex="-1"
				aria-modal="true"
				aria-labelledby="{layoutUid}-close-title"
				onclick={(e) => e.stopPropagation()}
			>
				<h2 id="{layoutUid}-close-title" class="{baseClass}__dialog-title">
					Close {pendingCloseGroup.tabs.length} tabs?
				</h2>
				<p class="{baseClass}__dialog-body">
					This pane contains {pendingCloseGroup.tabs.length} open tabs. Closing it removes all of them
					from this workspace.
				</p>
				<label class="{baseClass}__dialog-check">
					<input type="checkbox" bind:checked={dontShowCloseConfirm} />
					<span>Don't show this again</span>
				</label>
				<div class="{baseClass}__dialog-actions">
					<button
						type="button"
						class="{baseClass}__dialog-btn"
						onclick={() => (pendingCloseGroup = null)}
					>
						Cancel
					</button>
					<button
						type="button"
						class="{baseClass}__dialog-btn {baseClass}__dialog-btn--danger"
						onclick={confirmCloseGroup}
					>
						Close pane
					</button>
				</div>
			</div>
		</div>
	{/if}

	{#if statusBar}
		<footer class="{baseClass}__status-bar" aria-label="Status bar">
			{@render statusBar()}
		</footer>
	{/if}
</div>
