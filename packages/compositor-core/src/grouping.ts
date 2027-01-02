// Pane grouping grammar (ADR-0020). Grouped is the default; ungrouped panes
// hold one tab and hide the tab bar. Nested `group:` layouts stay a separate noun.

import type {
	DropSide,
	Id,
	LayoutConfig,
	NodeConfig,
	ParentEntry,
	SplitConfig,
	TabGroupConfig
} from './types.ts';
import { buildNodeParentMap, cloneConfig, ensureTabGroupIds, nodeConfigType } from './utils.ts';

function paneMidpoint(parent: ParentEntry): number {
	return (
		((parent.parent.splitPoints[parent.index - 1] ?? 0) +
			(parent.parent.splitPoints[parent.index] ?? 1)) /
		2
	);
}

/** Grouped unless the pane explicitly stores `grouped: false`. */
export function isPaneGrouped(pane: TabGroupConfig | null | undefined): boolean {
	return !pane || pane.grouped !== false;
}

/** Tab-bar height for one pane. Ungrouped panes reclaim the strip. */
export function paneTabBarHeight(pane: TabGroupConfig | null | undefined, baseHeight: number): number {
	return isPaneGrouped(pane) ? Math.max(0, Number(baseHeight) || 0) : 0;
}

export function findPaneById(node: NodeConfig | undefined, paneId: Id): TabGroupConfig | null {
	if (!node) return null;
	if (nodeConfigType(node) === 'tabGroup') {
		const group = node as TabGroupConfig;
		return group.id === paneId ? group : null;
	}
	const split = node as SplitConfig;
	for (let i = 0; i < split.views.length; i++) {
		const found = findPaneById(split.views[i], paneId);
		if (found) return found;
	}
	return null;
}

function markGrouped(pane: TabGroupConfig): void {
	if (pane.grouped === false) delete pane.grouped;
}

function markUngrouped(pane: TabGroupConfig): void {
	pane.grouped = false;
	pane.activeTabIndex = 0;
}

/** Adding a tab to an ungrouped pane groups it again. */
export function groupPaneIfNeeded(pane: TabGroupConfig): void {
	if (pane.tabs.length > 1) markGrouped(pane);
}

export function nearestPaneSide(
	pane: { x: number; y: number; w: number; h: number },
	point: { x: number; y: number }
): DropSide {
	const dLeft = point.x - pane.x;
	const dRight = pane.x + pane.w - point.x;
	const dTop = point.y - pane.y;
	const dBottom = pane.y + pane.h - point.y;
	let minD = dLeft;
	let side: DropSide = 'left';
	if (dRight < minD) {
		minD = dRight;
		side = 'right';
	}
	if (dTop < minD) {
		minD = dTop;
		side = 'top';
	}
	if (dBottom < minD) {
		side = 'bottom';
	}
	return side;
}

export interface DissolvePaneOptions {
	paneWidth: number;
	paneHeight: number;
	gap?: number;
	minPaneW?: number;
	minPaneH?: number;
}

function fitCount(span: number, min: number, gap: number): number {
	return Math.floor((span + gap) / (min + gap));
}

/** Split a multi-tab grouped pane into sibling panes. Results start grouped. */
export function dissolvePaneGroup(
	config: LayoutConfig,
	paneId: Id,
	opts: DissolvePaneOptions
): LayoutConfig | null {
	if (!config.root) return null;
	const next = cloneConfig(config);
	const pane = findPaneById(next.root, paneId);
	if (!pane || pane.tabs.length < 2) return null;

	const gap = opts.gap !== undefined ? opts.gap : 6;
	const minPaneW = opts.minPaneW !== undefined ? opts.minPaneW : 180;
	const minPaneH = opts.minPaneH !== undefined ? opts.minPaneH : 120;
	let dir: 'horizontal' | 'vertical' = opts.paneWidth >= opts.paneHeight ? 'horizontal' : 'vertical';
	let fit = fitCount(dir === 'horizontal' ? opts.paneWidth : opts.paneHeight, dir === 'horizontal' ? minPaneW : minPaneH, gap);
	if (fit < 2) {
		dir = dir === 'horizontal' ? 'vertical' : 'horizontal';
		fit = fitCount(dir === 'horizontal' ? opts.paneWidth : opts.paneHeight, dir === 'horizontal' ? minPaneW : minPaneH, gap);
		if (fit < 2) return null;
	}

	const tabsCopy = [...pane.tabs] as [Id, ...Id[]];
	const k = Math.min(tabsCopy.length, fit);
	const parentMap = next.root ? buildNodeParentMap(next.root) : new Map();
	const parent = parentMap.get(pane);
	const children: NodeConfig[] = [];
	const splitPoints: number[] = [];
	for (let i = 0; i < k; i++) {
		const chunk = (i === k - 1 ? tabsCopy.slice(i) : [tabsCopy[i]!]) as [Id, ...Id[]];
		if (i === 0) {
			pane.tabs = chunk;
			pane.activeTabIndex = 0;
			markGrouped(pane);
			children.push(pane);
		} else {
			children.push({ tabs: chunk, activeTabIndex: 0 });
		}
		if (i < k - 1) splitPoints.push(Number(((i + 1) / k).toFixed(4)));
	}
	const newSplit: SplitConfig = {
		direction: dir,
		views: children as [NodeConfig, NodeConfig, ...NodeConfig[]],
		splitPoints: splitPoints as [number, ...number[]]
	};
	if (parent) parent.parent.views[parent.index] = newSplit;
	else next.root = newSplit;
	ensureTabGroupIds(next.root, config.root);
	return next;
}

/**
 * Super+G / pane.toggleGroup. Group only: an ungrouped one-tab pane becomes
 * grouped and shows the bar. Grouped panes are a no-op.
 */
export function groupPaneGrouping(
	config: LayoutConfig,
	paneId: Id,
	_opts?: DissolvePaneOptions
): LayoutConfig | null {
	if (!config.root) return null;
	const pane = findPaneById(config.root, paneId);
	if (!pane || isPaneGrouped(pane)) return null;
	const next = cloneConfig(config);
	const target = findPaneById(next.root, paneId);
	if (!target) return null;
	markGrouped(target);
	return next;
}

/**
 * Super+Shift+G / pane.ungroupPane. One-tab grouped pane ungroups. Multi-tab
 * grouped pane dissolves into sibling panes. Ungrouped panes are a no-op.
 */
export function ungroupPaneGrouping(
	config: LayoutConfig,
	paneId: Id,
	opts: DissolvePaneOptions
): LayoutConfig | null {
	if (!config.root) return null;
	const pane = findPaneById(config.root, paneId);
	if (!pane || !isPaneGrouped(pane)) return null;
	if (pane.tabs.length > 1) return dissolvePaneGroup(config, paneId, opts);
	const next = cloneConfig(config);
	const target = findPaneById(next.root, paneId);
	if (!target || target.tabs.length !== 1) return null;
	markUngrouped(target);
	return next;
}

/**
 * Legacy combined toggle, kept for callers that still want group/ungroup in one
 * verb. The stage chords use `groupPaneGrouping` and `ungroupPaneGrouping`.
 */
export function togglePaneGrouping(
	config: LayoutConfig,
	paneId: Id,
	opts: DissolvePaneOptions
): LayoutConfig | null {
	if (!config.root) return null;
	const pane = findPaneById(config.root, paneId);
	if (!pane) return null;
	if (!isPaneGrouped(pane)) return groupPaneGrouping(config, paneId, opts);
	if (pane.tabs.length > 1) return dissolvePaneGroup(config, paneId, opts);
	return ungroupPaneGrouping(config, paneId, opts);
}

export interface LeavePaneOptions extends DissolvePaneOptions {}

/** Super+Alt+G / pane.leaveGroup. No-op on a one-tab pane. */
export function leavePaneGroup(
	config: LayoutConfig,
	paneId: Id,
	opts: LeavePaneOptions
): LayoutConfig | null {
	if (!config.root) return null;
	const next = cloneConfig(config);
	const pane = findPaneById(next.root, paneId);
	if (!pane || pane.tabs.length < 2) return null;

	const gap = opts.gap !== undefined ? opts.gap : 6;
	const minPaneW = opts.minPaneW !== undefined ? opts.minPaneW : 180;
	const minPaneH = opts.minPaneH !== undefined ? opts.minPaneH : 120;
	const canH = fitCount(opts.paneWidth, minPaneW, gap) >= 2;
	const canV = fitCount(opts.paneHeight, minPaneH, gap) >= 2;
	if (!canH && !canV) return null;
	const dir: 'horizontal' | 'vertical' = canH && opts.paneWidth >= opts.paneHeight ? 'horizontal' : canV ? 'vertical' : 'horizontal';

	const activeIndex = pane.activeTabIndex;
	const tabId = pane.tabs[activeIndex]!;
	pane.tabs.splice(activeIndex, 1);
	pane.activeTabIndex = Math.min(activeIndex, pane.tabs.length - 1);
	markGrouped(pane);
	const moved: TabGroupConfig = { tabs: [tabId], activeTabIndex: 0 };

	const parentMap = next.root ? buildNodeParentMap(next.root) : new Map();
	const parent = parentMap.get(pane);
	if (parent) {
		if (parent.parent.direction === dir) {
			parent.parent.views.splice(parent.index + 1, 0, moved);
			parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent));
		} else {
			parent.parent.views[parent.index] = {
				direction: dir,
				views: [pane, moved],
				splitPoints: [0.5]
			};
		}
	} else {
		next.root = {
			direction: dir,
			views: [pane, moved],
			splitPoints: [0.5]
		};
	}
	ensureTabGroupIds(next.root, config.root);
	return next;
}
