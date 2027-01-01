// Pure-TS, QV4-safe (ES2020) pointer drop decision logic (ADR-0010, ADR-0012).
// Renderers measure their own tabs and pass stage-local rectangles in.

import { groupPaneIfNeeded, isPaneGrouped, nearestPaneSide } from './grouping.ts';
import { paneMidpoint } from './operations.ts';
import {
	canSplitRect,
	hitTestLayout,
	type PaneRect,
	type Rect,
	type TabBarHeightOption,
	type ToolbarHeightOption,
	type ToolbarSide
} from './rectSolver.ts';
import type {
	DropSide,
	Id,
	LayoutConfig,
	NodeConfig,
	ParentEntry,
	TabGroupConfig
} from './types.ts';
import { buildNodeParentMap, ensureTabGroupIds, simplifyTabGroup } from './utils.ts';

/** Stage-local rectangles for one pane's tab strip and individual tabs. */
export interface TabStripMeasurement {
	stripRect: Rect;
	tabRects: readonly Rect[];
}

export interface DropHoverInput {
	panes: PaneRect[];
	/** Pointer coordinates in stage-local pixels. */
	point: { x: number; y: number };
	sourceTabGroup: TabGroupConfig;
	dragMode: 'tab' | 'group';
	dragTabCount: number;
	panePadding: number;
	borderWidth?: number;
	tabBarHeight: TabBarHeightOption;
	gap: number;
	minPaneW: number;
	minPaneH: number;
	canDropSide: (tabGroup: TabGroupConfig, side: DropSide) => boolean;
	measureTabStrip?: (pane: PaneRect) => TabStripMeasurement | null;
	/** Per-pane toolbar height (or 0 / omitted for none); chrome is never a drop target. */
	toolbarHeight?: ToolbarHeightOption;
	toolbarSide?: ToolbarSide;
}

export interface DropHoverResult {
	pane: PaneRect;
	kind: 'tabbar' | 'edge' | 'center';
	tabIndex?: number;
	side?: DropSide;
	ghostRect: Rect;
	blocked: boolean;
}

/**
 * Pure tab-strip insertion slot calculation in stage-local coordinates.
 */
export function computeTabInsertSlot(
	pointX: number,
	stripRect: Rect,
	tabRects: readonly Rect[],
	fallbackSlotX: number
): { tabIndex: number; ghostRect: Rect } {
	let tabIndex = tabRects.length;
	let slotX = fallbackSlotX;

	if (tabRects.length > 0) {
		for (let i = 0; i < tabRects.length; i++) {
			const tr = tabRects[i]!;
			if (pointX < tr.x + tr.w * 0.5) {
				tabIndex = i;
				slotX = tr.x - 2;
				break;
			}
		}
		if (tabIndex === tabRects.length) {
			const lastR = tabRects[tabRects.length - 1]!;
			slotX = lastR.x + lastR.w + 1;
		}
	}

	const clampedX = Math.max(stripRect.x, Math.min(stripRect.x + stripRect.w - 3, slotX));
	return {
		tabIndex,
		ghostRect: {
			x: clampedX,
			y: stripRect.y,
			w: 3,
			h: Math.max(16, stripRect.h)
		}
	};
}

/**
 * Pure drop-target resolution over solved leaf panes.
 * Returns null when the pointer misses all panes, targets a locked pane,
 * or represents a no-op self-drop.
 */
export function computeDropHover(input: DropHoverInput): DropHoverResult | null {
	const borderWidth = input.borderWidth !== undefined ? input.borderWidth : 1;
	const rawTabBar = input.tabBarHeight;
	const hit = hitTestLayout(input.panes, input.point, {
		panePadding: input.panePadding,
		borderWidth,
		tabBarHeight: (pane) => {
			const base = typeof rawTabBar === 'function' ? rawTabBar(pane) : rawTabBar;
			return isPaneGrouped(pane.config) ? base : 0;
		},
		toolbarHeight: input.toolbarHeight,
		toolbarSide: input.toolbarSide
	});
	if (!hit) return null;

	const pane = hit.pane;
	if (pane.config.locked) return null;
	if (hit.kind === 'toolbar') return null;

	if (hit.kind === 'tabbar') {
		const measurement = input.measureTabStrip ? input.measureTabStrip(pane) : null;
		if (!measurement) return null;
		const fallbackSlotX = pane.x + borderWidth + input.panePadding;
		const slot = computeTabInsertSlot(
			input.point.x,
			measurement.stripRect,
			measurement.tabRects,
			fallbackSlotX
		);
		return {
			pane,
			kind: 'tabbar',
			tabIndex: slot.tabIndex,
			ghostRect: slot.ghostRect,
			blocked: false
		};
	}

	let kind: 'tabbar' | 'edge' | 'center' = hit.kind === 'toolbar' ? 'center' : hit.kind;
	let side = hit.kind === 'edge' ? hit.side : undefined;
	// Ungrouped panes have no tab strip; a body drop splits instead of joining.
	if (kind === 'center' && !isPaneGrouped(pane.config)) {
		kind = 'edge';
		side = nearestPaneSide(pane, input.point);
	}

	if (kind === 'edge') {
		if (!side) return null;
		// Do not split a single-tab pane (or whole-group drag) onto itself.
		if (
			pane.config === input.sourceTabGroup &&
			(input.dragMode === 'group' || input.sourceTabGroup.tabs.length <= input.dragTabCount)
		) {
			return null;
		}
		const depthAllowed = input.canDropSide(pane.config, side);
		const sizeAllowed = canSplitRect(pane, side, {
			gap: input.gap,
			minPaneW: input.minPaneW,
			minPaneH: input.minPaneH
		});
		const blocked = !sizeAllowed || !depthAllowed;
		let ghostRect: Rect;
		if (side === 'left') ghostRect = { x: pane.x, y: pane.y, w: pane.w * 0.5, h: pane.h };
		else if (side === 'right')
			ghostRect = { x: pane.x + pane.w * 0.5, y: pane.y, w: pane.w * 0.5, h: pane.h };
		else if (side === 'top') ghostRect = { x: pane.x, y: pane.y, w: pane.w, h: pane.h * 0.5 };
		else ghostRect = { x: pane.x, y: pane.y + pane.h * 0.5, w: pane.w, h: pane.h * 0.5 };
		return { pane, kind: 'edge', side, ghostRect, blocked };
	}

	// Center drop merges into another grouped pane.
	if (pane.config === input.sourceTabGroup) return null;
	return {
		pane,
		kind: 'center',
		ghostRect: { x: pane.x, y: pane.y, w: pane.w, h: pane.h },
		blocked: false
	};
}

/** Convenience helper to check if a pane id is valid for a drag hover. */
export type DropHoverPaneId = Id;

export interface DropCommitInput {
	config: LayoutConfig;
	source: TabGroupConfig;
	hover: DropHoverResult;
	tabIds: readonly Id[];
	activeTabId: Id;
}

export interface DropCommitResult {
	committed: boolean;
	blocked: boolean;
	samePaneReorder: boolean;
	activeViewId: Id | null;
}

/**
 * Pure layout-tree mutation for committing a resolved `DropHoverResult`.
 * Matches `HorizonLayout.svelte`'s pointer-drop semantics for Web and svelte-qml.
 */
export function commitDropHover(input: DropCommitInput): DropCommitResult {
	const hover = input.hover;
	if (!input.config.root || input.tabIds.length === 0) {
		return { committed: false, blocked: false, samePaneReorder: false, activeViewId: null };
	}
	if (hover.blocked) {
		return { committed: false, blocked: true, samePaneReorder: false, activeViewId: null };
	}

	const source = input.source;
	const dest = hover.pane.config;
	const tabIds = [...input.tabIds] as [Id, ...Id[]];
	const activeIdxInMoved = Math.max(0, tabIds.indexOf(input.activeTabId));

	if (hover.kind === 'tabbar' && source === dest) {
		// Same-pane tab reorder (keep live pane identity intact).
		const rawInsert = hover.tabIndex !== undefined ? hover.tabIndex : dest.tabs.length;
		let removedCountBefore = 0;
		for (let i = 0; i < tabIds.length; i++) {
			const idx = dest.tabs.indexOf(tabIds[i]!);
			if (idx !== -1 && idx < rawInsert) removedCountBefore++;
		}
		for (let i = dest.tabs.length - 1; i >= 0; i--) {
			if (tabIds.indexOf(dest.tabs[i]!) !== -1) dest.tabs.splice(i, 1);
		}
		const insertAt = Math.min(Math.max(0, rawInsert - removedCountBefore), dest.tabs.length);
		dest.tabs.splice(insertAt, 0, ...tabIds);
		dest.activeTabIndex = insertAt + activeIdxInMoved;
		return {
			committed: true,
			blocked: false,
			samePaneReorder: true,
			activeViewId: tabIds[activeIdxInMoved]!
		};
	}

	const nodeParentMap = buildNodeParentMap(input.config.root);

	if (hover.kind === 'tabbar' || hover.kind === 'center') {
		for (let i = source.tabs.length - 1; i >= 0; i--) {
			if (tabIds.indexOf(source.tabs[i]!) !== -1) source.tabs.splice(i, 1);
		}
		if (source.tabs.length > 0) {
			source.activeTabIndex = Math.min(source.activeTabIndex, source.tabs.length - 1);
		} else {
			simplifyTabGroup(source, nodeParentMap, input.config);
		}

		groupPaneIfNeeded(dest);
		const targetIdx =
			hover.kind === 'tabbar'
				? hover.tabIndex !== undefined
					? hover.tabIndex
					: dest.tabs.length
				: dest.tabs.length;
		const insertAt = Math.min(Math.max(0, targetIdx), dest.tabs.length);
		dest.tabs.splice(insertAt, 0, ...tabIds);
		dest.activeTabIndex = insertAt + activeIdxInMoved;
		ensureTabGroupIds(input.config.root);
		return {
			committed: true,
			blocked: false,
			samePaneReorder: false,
			activeViewId: tabIds[activeIdxInMoved]!
		};
	}

	if (hover.kind === 'edge' && hover.side) {
		const side = hover.side;
		const splitDirection = side === 'left' || side === 'right' ? 'horizontal' : 'vertical';
		const isAfter = side === 'right' || side === 'bottom';
		const movedGroup: TabGroupConfig = { tabs: tabIds, activeTabIndex: activeIdxInMoved };

		for (let i = source.tabs.length - 1; i >= 0; i--) {
			if (tabIds.indexOf(source.tabs[i]!) !== -1) source.tabs.splice(i, 1);
		}
		if (source.tabs.length > 0) {
			source.activeTabIndex = Math.min(source.activeTabIndex, source.tabs.length - 1);
		} else {
			simplifyTabGroup(source, nodeParentMap, input.config);
		}
		if (source.tabs.length > 1) groupPaneIfNeeded(source);

		const updatedParentMap = input.config.root
			? buildNodeParentMap(input.config.root)
			: new Map<NodeConfig, ParentEntry>();
		const parent = updatedParentMap.get(dest);
		if (parent) {
			if (parent.parent.direction === splitDirection) {
				const insertIndex = parent.index + (isAfter ? 1 : 0);
				parent.parent.views.splice(insertIndex, 0, movedGroup);
				parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent));
			} else {
				parent.parent.views[parent.index] = {
					direction: splitDirection,
					views: isAfter ? [dest, movedGroup] : [movedGroup, dest],
					splitPoints: [0.5]
				};
			}
		} else {
			input.config.root = {
				direction: splitDirection,
				views: isAfter ? [dest, movedGroup] : [movedGroup, dest],
				splitPoints: [0.5]
			};
		}
		ensureTabGroupIds(input.config.root);
		return {
			committed: true,
			blocked: false,
			samePaneReorder: false,
			activeViewId: input.activeTabId
		};
	}

	return { committed: false, blocked: false, samePaneReorder: false, activeViewId: null };
}

