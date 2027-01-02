// Pure-TS, QV4-safe (ES2020) layout tree operations (ADR-0012).
// Zero DOM, CSS, or Svelte imports so it runs unchanged in Web and svelte-qml.

import {
	DEFAULT_MIN_HEIGHT_RATIO,
	DEFAULT_MIN_WIDTH_RATIO,
	type Id,
	type LayoutConfig,
	type MaximizeMode,
	type NodeConfig,
	type ParentEntry,
	type SplitConfig,
	type TabGroupConfig
} from './types.ts';
import { groupPaneGrouping, leavePaneGroup, ungroupPaneGrouping } from './grouping.ts';
import {
	buildNodeParentMap,
	cloneConfig,
	ensureTabGroupIds,
	nodeConfigType,
	simplifyTabGroup
} from './utils.ts';

/** A directional command used by split operations and the layout handle. */
export type PaneDirection = 'left' | 'right' | 'up' | 'down';

/** φ⁻¹ — major pane fraction for Fibonacci tiling (existing pane keeps the larger share). */
export const FIBONACCI_MAJOR_RATIO = 1 / ((1 + Math.sqrt(5)) / 2);

export const FIBONACCI_MINOR_RATIO = 1 - FIBONACCI_MAJOR_RATIO;

/**
 * Dwindle-style spiral (Hyprland / i3-like): keep a large strip, tuck each new pane into
 * the remaining corner. Root → split right; after a horizontal parent → up; after vertical → left.
 */
export function fibonacciPaneDirection(
	tabGroup: TabGroupConfig,
	nodeParentMap: ReturnType<typeof buildNodeParentMap>
): PaneDirection {
	const parent = nodeParentMap.get(tabGroup);
	if (!parent) return 'right';
	return parent.parent.direction === 'horizontal' ? 'up' : 'left';
}

/** Split point so the pane being split keeps the φ major share for this direction. */
export function fibonacciSplitPointForDirection(direction: PaneDirection): number {
	const isFirst = direction === 'left' || direction === 'up';
	return isFirst ? FIBONACCI_MINOR_RATIO : FIBONACCI_MAJOR_RATIO;
}

/** A tab group's non-empty tab tuple. */
type TabIds = TabGroupConfig['tabs'];

export interface LayoutOperationOptions {
	/** Maximum nesting depth for splits. Default: 6. */
	maxDepth?: number;
	/** Minimum pane width fraction of its split container. Default: 0.1. */
	minWidthRatio?: number;
	/** Minimum pane height fraction of its split container. Default: 0.2. */
	minHeightRatio?: number;
}

const DEFAULT_MAX_DEPTH = 6;

function splitAxis(direction: PaneDirection): SplitConfig['direction'] {
	return direction === 'left' || direction === 'right' ? 'horizontal' : 'vertical';
}

function asTabIds(tabs: Id[]): TabIds {
	return tabs as TabIds;
}

function resolveOptions(options: LayoutOperationOptions = {}) {
	return {
		maxDepth: options.maxDepth ?? DEFAULT_MAX_DEPTH,
		minWidthRatio: options.minWidthRatio ?? DEFAULT_MIN_WIDTH_RATIO,
		minHeightRatio: options.minHeightRatio ?? DEFAULT_MIN_HEIGHT_RATIO
	};
}

/** Depth of a node from the root (root children report 1). */
export function getNodeDepth(
	node: NodeConfig,
	nodeParentMap: ReturnType<typeof buildNodeParentMap>,
	depth = 1
): number {
	const parent = nodeParentMap.get(node);
	if (!parent) return depth;
	return getNodeDepth(parent.parent, nodeParentMap, depth + 1);
}

/** The first tab group in document order. */
export function findFirstTabGroup(node: NodeConfig): TabGroupConfig {
	if (nodeConfigType(node) === 'tabGroup') return node as TabGroupConfig;
	return findFirstTabGroup((node as SplitConfig).views[0]!);
}

/** The tab group that contains `viewId`, or null. */
export function findTabGroupForViewId(node: NodeConfig, viewId: Id): TabGroupConfig | null {
	if (nodeConfigType(node) === 'tabGroup') {
		const tabGroup = node as TabGroupConfig;
		return tabGroup.tabs.includes(viewId) ? tabGroup : null;
	}
	for (const child of (node as SplitConfig).views) {
		const found = findTabGroupForViewId(child, viewId);
		if (found) return found;
	}
	return null;
}

/** Every tab view id in the tree (does not recurse into nested layouts). */
export function collectTabViewIds(config: LayoutConfig): Id[] {
	const ids: Id[] = [];
	if (!config.root) return ids;
	const walk = (node: NodeConfig) => {
		if (nodeConfigType(node) === 'tabGroup') {
			for (const id of (node as TabGroupConfig).tabs) ids.push(id);
			return;
		}
		for (const child of (node as SplitConfig).views) walk(child);
	};
	walk(config.root);
	return ids;
}

/** Midpoint of the split-point gap that precedes `parent.index`. */
export function paneMidpoint(parent: ParentEntry): number {
	return (
		((parent.parent.splitPoints[parent.index - 1] ?? 0) +
			(parent.parent.splitPoints[parent.index] ?? 1)) /
		2
	);
}

/** Whether a tab group can be split along `splitDirection` without violating depth/min constraints. */
export function canSplitTabGroup(
	tabGroup: TabGroupConfig,
	splitDirection: SplitConfig['direction'],
	nodeParentMap: ReturnType<typeof buildNodeParentMap>,
	options: LayoutOperationOptions = {}
): boolean {
	const { maxDepth, minWidthRatio, minHeightRatio } = resolveOptions(options);
	const parent = nodeParentMap.get(tabGroup);

	if (parent?.parent.direction === splitDirection) {
		const minRatio = splitDirection === 'horizontal' ? minWidthRatio : minHeightRatio;
		return (
			((parent.parent.splitPoints[parent.index] ?? 1) -
				(parent.parent.splitPoints[parent.index - 1] ?? 0)) /
				2 >=
			minRatio
		);
	}

	return getNodeDepth(tabGroup, nodeParentMap) + 1 <= maxDepth;
}

function repairSplitPoints(node: NodeConfig, options: LayoutOperationOptions = {}): void {
	const { minWidthRatio, minHeightRatio } = resolveOptions(options);
	if (nodeConfigType(node) === 'tabGroup') return;
	const split = node as SplitConfig;
	const minRatio = split.direction === 'horizontal' ? minWidthRatio : minHeightRatio;
	for (let i = 0; i < split.splitPoints.length; i++) {
		const lower = (split.splitPoints[i - 1] ?? 0) + minRatio;
		const upper = (split.splitPoints[i + 1] ?? 1) - minRatio;
		const clamped = Number(Math.min(Math.max(split.splitPoints[i]!, lower), upper).toFixed(4));
		split.splitPoints[i] = clamped;
	}
	for (const child of split.views) repairSplitPoints(child, options);
}

/**
 * Split a single tab group in `direction`, inserting `newViewId` as the new pane.
 * Mutates `config` (pass a clone) and returns the created view id.
 */
function splitSingleTabGroupInLayout(
	config: LayoutConfig,
	tabGroup: TabGroupConfig,
	direction: PaneDirection,
	newViewId: Id,
	options: LayoutOperationOptions = {},
	initialSplitPoint = 0.5
): { config: LayoutConfig; newViewId: Id | null } {
	if (!config.root) return { config, newViewId: null };

	const splitDirection = splitAxis(direction);
	const nodeParentMap = buildNodeParentMap(config.root);
	if (!canSplitTabGroup(tabGroup, splitDirection, nodeParentMap, options)) {
		return { config, newViewId: null };
	}

	const newGroup: TabGroupConfig = { tabs: [newViewId], activeTabIndex: 0 };
	const parent = nodeParentMap.get(tabGroup);
	const isFirst = direction === 'left' || direction === 'up';

	if (!parent || parent.parent.direction !== splitDirection) {
		const split: SplitConfig = {
			direction: splitDirection,
			views: isFirst ? [newGroup, tabGroup] : [tabGroup, newGroup],
			splitPoints: [initialSplitPoint]
		};
		if (parent) {
			parent.parent.views[parent.index] = split;
		} else {
			config.root = split;
		}
	} else {
		const insertIndex = parent.index + (isFirst ? 0 : 1);
		parent.parent.views.splice(insertIndex, 0, newGroup);
		parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent));
	}

	if (config.root) repairSplitPoints(config.root, options);
	return { config, newViewId };
}

/**
 * Create a new pane by splitting the tab group that holds `activeTabId`.
 * Set `newViewId` to the view registered by the caller for the new pane.
 */
export function splitNewPaneInLayout(
	config: LayoutConfig,
	activeTabId: Id,
	direction: PaneDirection,
	newViewId: Id,
	options: LayoutOperationOptions = {}
): { config: LayoutConfig; newViewId: Id | null } {
	if (!config.root) return { config, newViewId: null };
	const group = findTabGroupForViewId(config.root, activeTabId);
	if (!group) return { config, newViewId: null };

	const next = cloneConfig(config);
	const clonedGroup = findTabGroupForViewId(next.root!, activeTabId);
	if (!clonedGroup) return { config, newViewId: null };
	return splitSingleTabGroupInLayout(next, clonedGroup, direction, newViewId, options);
}

/**
 * Fibonacci / dwindle new-pane split: alternate axis from parent split and φ major share
 * on the pane being split.
 */
export function splitFibonacciNewPaneInLayout(
	config: LayoutConfig,
	activeTabId: Id,
	newViewId: Id,
	options: LayoutOperationOptions = {}
): { config: LayoutConfig; newViewId: Id | null } {
	if (!config.root) return { config, newViewId: null };
	const group = findTabGroupForViewId(config.root, activeTabId);
	if (!group) return { config, newViewId: null };

	const next = cloneConfig(config);
	const clonedGroup = findTabGroupForViewId(next.root!, activeTabId);
	if (!clonedGroup) return { config, newViewId: null };

	const nodeParentMap = buildNodeParentMap(next.root!);
	const direction = fibonacciPaneDirection(clonedGroup, nodeParentMap);
	return splitSingleTabGroupInLayout(
		next,
		clonedGroup,
		direction,
		newViewId,
		options,
		fibonacciSplitPointForDirection(direction)
	);
}

/** Split `viewId` out of a multi-tab group into an adjacent pane. */
export function splitViewInLayout(
	config: LayoutConfig,
	viewId: Id,
	direction: PaneDirection,
	options: LayoutOperationOptions = {}
): LayoutConfig {
	const next = cloneConfig(config);
	if (!next.root) return config;

	const tabGroup = findTabGroupForViewId(next.root, viewId);
	if (!tabGroup || tabGroup.tabs.length <= 1) return config;

	const tabIndex = tabGroup.tabs.indexOf(viewId);
	if (tabIndex === -1) return config;

	const splitDirection = splitAxis(direction);
	const nodeParentMap = buildNodeParentMap(next.root);
	if (!canSplitTabGroup(tabGroup, splitDirection, nodeParentMap, options)) return config;

	const tabToSplitOut = tabGroup.tabs[tabIndex]!;
	const oldActiveTabIndex = tabGroup.activeTabIndex;
	const newTabGroup: TabGroupConfig = { tabs: [tabToSplitOut], activeTabIndex: 0 };
	const parent = nodeParentMap.get(tabGroup);
	const isCurrentTabFirst = direction === 'left' || direction === 'up';
	const createsNestedSplit = !parent || parent.parent.direction !== splitDirection;

	tabGroup.tabs = asTabIds(tabGroup.tabs.filter((_, index) => index !== tabIndex));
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
			next.root = split;
		}
	} else if (parent) {
		const insertIndex = parent.index + (isCurrentTabFirst ? 0 : 1);
		parent.parent.views.splice(insertIndex, 0, newTabGroup);
		parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent));
	}

	if (next.root) repairSplitPoints(next.root, options);
	return next;
}

/** Whether `viewId` lives in the same tab group as `anchorId` (same pane). */
export function viewsShareTabGroup(
	root: NodeConfig | undefined,
	anchorId: Id,
	viewId: Id
): boolean {
	if (!root) return false;
	const group = findTabGroupForViewId(root, anchorId);
	return group ? group.tabs.includes(viewId) : false;
}

/** Whether a split/node subtree contains `viewId` (includes nested group layouts). */
export function nodeContainsViewId(
	node: NodeConfig,
	viewId: Id,
	groupLayouts?: Record<string, LayoutConfig>
): boolean {
	const walk = (n: NodeConfig): boolean => {
		if (nodeConfigType(n) === 'tabGroup') {
			const group = n as TabGroupConfig;
			if (group.tabs.includes(viewId)) return true;
			if (!groupLayouts) return false;
			for (const tabId of group.tabs) {
				const inner = resolveGroupLayout(groupLayouts, tabId);
				if (inner?.root && walk(inner.root)) return true;
			}
			return false;
		}
		for (const child of (n as SplitConfig).views) {
			if (walk(child)) return true;
		}
		return false;
	};
	return walk(node);
}

function resolveGroupLayout(
	groupLayouts: Record<string, LayoutConfig>,
	tabId: Id
): LayoutConfig | undefined {
	const plain = tabId.startsWith('group:') ? tabId.slice(6) : tabId;
	return groupLayouts[plain] ?? groupLayouts[tabId] ?? groupLayouts[`group:${plain}`];
}

export function isMaximizedForView(
	config: LayoutConfig,
	viewId: Id,
	mode: MaximizeMode
): boolean {
	if (!config.maximizedView || (config.maximizeMode ?? 'tab') !== mode) return false;
	if (mode === 'tab') return config.maximizedView === viewId;
	if (!config.root) return false;
	return viewsShareTabGroup(config.root, config.maximizedView, viewId);
}

/** Toggle tab or pane fullscreen for `viewId` (default: tab). */
export function toggleMaximizedView(
	config: LayoutConfig,
	viewId: Id,
	mode: MaximizeMode = 'tab'
): LayoutConfig {
	const next = cloneConfig(config);
	const activeMode = next.maximizeMode ?? 'tab';
	if (
		next.maximizedView &&
		activeMode === mode &&
		(mode === 'tab'
			? next.maximizedView === viewId
			: viewsShareTabGroup(next.root, next.maximizedView, viewId))
	) {
		delete next.maximizedView;
		delete next.maximizeMode;
		return next;
	}
	next.maximizedView = viewId;
	next.maximizeMode = mode;
	return next;
}

/** Activate `viewId`; when already maximized, keep it maximized. */
export function activateTabInLayout(
	config: LayoutConfig,
	viewId: Id,
	options?: { maximize?: boolean }
): LayoutConfig {
	const next = cloneConfig(config);
	if (!next.root || !findTabGroupForViewId(next.root, viewId)) return config;
	const group = findTabGroupForViewId(next.root, viewId)!;
	group.activeTabIndex = group.tabs.indexOf(viewId);
	if (options?.maximize || next.maximizedView) next.maximizedView = viewId;
	return next;
}

/** Cycle the active tab within the group that holds `activeTabId`. */
export function selectAdjacentTabInLayout(
	config: LayoutConfig,
	activeTabId: Id,
	delta: -1 | 1
): LayoutConfig {
	const next = cloneConfig(config);
	if (!next.root) return config;

	const group = findTabGroupForViewId(next.root, activeTabId);
	if (!group || group.tabs.length <= 1) return config;

	const currentIndex = group.tabs.indexOf(activeTabId);
	const from = currentIndex >= 0 ? currentIndex : group.activeTabIndex;
	group.activeTabIndex = (from + delta + group.tabs.length) % group.tabs.length;
	const nextId = group.tabs[group.activeTabIndex]!;
	// Keep fullscreen focused on the newly active sibling.
	if (next.maximizedView) next.maximizedView = nextId;
	return next;
}

export const GROUP_VIEW_PREFIX = 'group:';

export function isGroupViewId(id: string): boolean {
	return typeof id === 'string' && id.startsWith(GROUP_VIEW_PREFIX);
}

export function toGroupViewId(id: string): string {
	return `${GROUP_VIEW_PREFIX}${id}`;
}

export function toGroupId(viewId: string): string | null {
	return isGroupViewId(viewId) ? viewId.slice(GROUP_VIEW_PREFIX.length) : null;
}

export interface TabNavLeaf {
	viewId: string;
	groupViewId: string | null;
}

export type SelectAdjacentTabDrillingResult = {
	config: LayoutConfig;
	groupUpdates: Record<string, LayoutConfig>;
	focusViewId: string;
	focusGroupViewId: string | null;
};

function collectTabsInOrder(node: NodeConfig): string[] {
	const tabs: string[] = [];
	const walk = (n: NodeConfig) => {
		if (nodeConfigType(n) === 'tabGroup') {
			for (const id of (n as TabGroupConfig).tabs) tabs.push(id);
			return;
		}
		for (const child of (n as SplitConfig).views) walk(child);
	};
	walk(node);
	return tabs;
}

export function primaryActiveTabId(config: LayoutConfig): string | null {
	if (!config.root) return null;
	if (config.maximizedView) return config.maximizedView;
	const group = findFirstTabGroup(config.root);
	if (!group || group.tabs.length === 0) return null;
	return group.tabs[group.activeTabIndex] ?? group.tabs[0] ?? null;
}

/** True when `activeViewId` is a tab in this group or inside a nested group tab. */
export function tabGroupContainsActiveView(
	tabGroup: TabGroupConfig,
	activeViewId: Id | undefined,
	groupLayouts?: Readonly<Record<string, LayoutConfig>>
): boolean {
	if (!activeViewId) return false;
	if (tabGroup.tabs.includes(activeViewId)) return true;
	if (!groupLayouts) return false;
	for (const tabId of tabGroup.tabs) {
		const isPrefixed = tabId.startsWith(GROUP_VIEW_PREFIX);
		const groupId = isPrefixed ? tabId.slice(GROUP_VIEW_PREFIX.length) : tabId;
		const inner = groupLayouts[groupId] ?? groupLayouts[tabId];
		if (inner?.root && findTabGroupForViewId(inner.root, activeViewId)) return true;
	}
	return false;
}

function resolveOuterScopeGroup(
	config: LayoutConfig,
	activeViewId: string,
	groupLayouts: Readonly<Record<string, LayoutConfig>>,
	activeGroupViewId?: string | null
): TabGroupConfig | null {
	if (!config.root) return null;

	if (activeGroupViewId && (activeGroupViewId.startsWith(GROUP_VIEW_PREFIX) || groupLayouts[activeGroupViewId])) {
		const tg = findTabGroupForViewId(config.root, activeGroupViewId);
		if (tg) return tg;
	}
	if (activeViewId.startsWith(GROUP_VIEW_PREFIX) || groupLayouts[activeViewId]) {
		const tg = findTabGroupForViewId(config.root, activeViewId);
		if (tg) return tg;
	}
	let current = activeViewId;
	const visited = new Set<string>();
	while (current && !visited.has(current)) {
		visited.add(current);
		const tg = findTabGroupForViewId(config.root, current);
		if (tg) return tg;
		let nextCurrent: string | null = null;
		for (const [groupId, inner] of Object.entries(groupLayouts)) {
			if (inner?.root && findTabGroupForViewId(inner.root, current)) {
				const groupViewId = groupId.startsWith(GROUP_VIEW_PREFIX) ? groupId : `${GROUP_VIEW_PREFIX}${groupId}`;
				nextCurrent = groupViewId;
				break;
			}
		}
		if (!nextCurrent) break;
		current = nextCurrent;
	}
	return findTabGroupForViewId(config.root, activeViewId);
}

function expandTabNav(
	tabId: string,
	parentGroupId: string | null,
	groupLayouts: Readonly<Record<string, LayoutConfig>>,
	seen = new Set<string>()
): TabNavLeaf[] {
	if (seen.has(tabId)) return [];
	seen.add(tabId);
	const isPrefixed = tabId.startsWith(GROUP_VIEW_PREFIX);
	const groupId = isPrefixed ? tabId.slice(GROUP_VIEW_PREFIX.length) : tabId;
	const inner = groupLayouts[groupId] ?? groupLayouts[tabId];
	if (!inner?.root) {
		return [{ viewId: tabId, groupViewId: parentGroupId }];
	}
	const result: TabNavLeaf[] = [];
	for (const innerId of collectTabsInOrder(inner.root)) {
		result.push(...expandTabNav(innerId, tabId, groupLayouts, seen));
	}
	return result;
}

/** Flatten one outer tab row, expanding each group into its container tab order. */
export function flattenTabNavigationOrder(
	scopeGroup: TabGroupConfig,
	groupLayouts: Readonly<Record<string, LayoutConfig>>
): TabNavLeaf[] {
	const result: TabNavLeaf[] = [];
	for (const tabId of scopeGroup.tabs) {
		result.push(...expandTabNav(tabId, null, groupLayouts));
	}
	return result;
}

function resolveTabNavCursor(
	order: readonly TabNavLeaf[],
	activeViewId: string,
	groupLayouts: Readonly<Record<string, LayoutConfig>>,
	activeGroupViewId?: string | null
): TabNavLeaf | null {
	if (order.length === 0) return null;

	const exact = order.find((entry) => entry.viewId === activeViewId);
	if (exact) return exact;

	const groupContext =
		activeGroupViewId && (activeGroupViewId.startsWith(GROUP_VIEW_PREFIX) || groupLayouts[activeGroupViewId])
			? activeGroupViewId
			: activeViewId.startsWith(GROUP_VIEW_PREFIX) || groupLayouts[activeViewId]
				? activeViewId
				: null;

	if (groupContext) {
		const match = order.find((entry) => entry.groupViewId === groupContext);
		if (match) return match;
	}

	for (const [groupId, inner] of Object.entries(groupLayouts)) {
		if (!inner?.root || !findTabGroupForViewId(inner.root, activeViewId)) continue;
		const groupViewId = groupId.startsWith(GROUP_VIEW_PREFIX) ? groupId : `${GROUP_VIEW_PREFIX}${groupId}`;
		const match = order.find(
			(entry) => (entry.groupViewId === groupViewId || entry.groupViewId === groupId) && entry.viewId === activeViewId
		);
		if (match) return match;
	}

	return order[0] ?? null;
}

/**
 * Cycle tabs in the active outer row, drilling into group containers then continuing out.
 * Activation only — does not move tabs across group boundaries.
 */
export function selectAdjacentTabDrillingGroups(
	config: LayoutConfig,
	activeViewId: string,
	delta: -1 | 1,
	groupLayouts: Readonly<Record<string, LayoutConfig>>,
	options?: { activeGroupViewId?: string | null }
): SelectAdjacentTabDrillingResult | null {
	if (!config.root) return null;

	const scopeGroup = resolveOuterScopeGroup(
		config,
		activeViewId,
		groupLayouts,
		options?.activeGroupViewId
	);
	if (!scopeGroup) return null;

	const order = flattenTabNavigationOrder(scopeGroup, groupLayouts);
	if (order.length <= 1) return null;

	const cursor = resolveTabNavCursor(order, activeViewId, groupLayouts, options?.activeGroupViewId);
	if (!cursor) return null;

	const index = order.indexOf(cursor);
	if (index < 0) return null;
	const nextLeaf = order[(index + delta + order.length) % order.length];
	if (!nextLeaf) return null;

	const nextConfig = cloneConfig(config);
	if (!nextConfig.root) return null;
	const groupUpdates: Record<string, LayoutConfig> = {};

	// Recursively activate tab in ancestors
	let current = nextLeaf.viewId;
	const visited = new Set<string>();
	while (current && !visited.has(current)) {
		visited.add(current);
		let foundInGroup = false;
		for (const [gid, glayout] of Object.entries(groupLayouts)) {
			if (glayout?.root && findTabGroupForViewId(glayout.root, current)) {
				const isPrefixed = gid.startsWith(GROUP_VIEW_PREFIX);
				const plainGid = isPrefixed ? gid.slice(GROUP_VIEW_PREFIX.length) : gid;
				const inner = groupUpdates[plainGid] ? cloneConfig(groupUpdates[plainGid]!) : cloneConfig(glayout);
				if (inner.root) {
					const tg = findTabGroupForViewId(inner.root, current);
					if (tg) {
						tg.activeTabIndex = tg.tabs.indexOf(current);
					}
					if (inner.maximizedView) inner.maximizedView = current;
					groupUpdates[plainGid] = inner;
					if (isPrefixed) groupUpdates[gid] = inner;
				}
				current = gid;
				foundInGroup = true;
				break;
			}
		}
		if (!foundInGroup) {
			const tg = findTabGroupForViewId(nextConfig.root, current);
			if (tg) {
				tg.activeTabIndex = tg.tabs.indexOf(current);
			}
			if (nextConfig.maximizedView) nextConfig.maximizedView = current;
			break;
		}
	}

	return {
		config: nextConfig,
		groupUpdates,
		focusViewId: nextLeaf.viewId,
		focusGroupViewId: nextLeaf.groupViewId
	};
}

/** Swap the active tab with its neighbour in the same tab row. */
export function moveActiveTabInLayout(
	config: LayoutConfig,
	activeTabId: Id,
	delta: -1 | 1
): LayoutConfig {
	const next = cloneConfig(config);
	if (!next.root) return config;

	const group = findTabGroupForViewId(next.root, activeTabId);
	if (!group || group.tabs.length <= 1) return config;

	const index = group.tabs.indexOf(activeTabId);
	if (index < 0) return config;
	const targetIndex = index + delta;
	if (targetIndex < 0 || targetIndex >= group.tabs.length) return config;

	const tabs = [...group.tabs];
	[tabs[index], tabs[targetIndex]] = [tabs[targetIndex]!, tabs[index]!];
	group.tabs = asTabIds(tabs);
	group.activeTabIndex = targetIndex;
	return next;
}

/** Insert `newViewId` immediately after `anchorViewId` in the same tab row. */
export function insertViewAfterInLayout(
	config: LayoutConfig,
	anchorViewId: Id,
	newViewId: Id
): LayoutConfig {
	const next = cloneConfig(config);
	if (!next.root) return config;

	const group = findTabGroupForViewId(next.root, anchorViewId);
	if (!group) return config;

	const index = group.tabs.indexOf(anchorViewId);
	if (index < 0) return config;

	const tabs = [...group.tabs];
	tabs.splice(index + 1, 0, newViewId);
	group.tabs = asTabIds(tabs);
	group.activeTabIndex = index + 1;
	return next;
}

/**
 * Replace `viewId` with `groupViewId` in place (wrap-in-place), keeping the
 * active slot. Returns null when the view cannot be found.
 */
export function wrapViewInGroupInLayout(
	config: LayoutConfig,
	viewId: Id,
	groupViewId: Id
): LayoutConfig | null {
	if (!config.root) return null;
	const next = cloneConfig(config);
	if (!next.root) return null;
	const group = findTabGroupForViewId(next.root, viewId);
	if (!group) return null;

	const index = group.tabs.indexOf(viewId);
	if (index < 0) return null;

	const tabs = [...group.tabs];
	tabs[index] = groupViewId;
	group.tabs = asTabIds(tabs);
	group.activeTabIndex = index;

	if (next.maximizedView === viewId) next.maximizedView = groupViewId;
	return next;
}

/** Remove `viewId` from the layout, collapsing its group/split when it empties. */
export function removeViewFromLayout(config: LayoutConfig, viewId: Id): LayoutConfig {
	const next = cloneConfig(config);
	if (!next.root) return config;

	const group = findTabGroupForViewId(next.root, viewId);
	if (!group) return config;

	const index = group.tabs.indexOf(viewId);
	if (index === -1) return config;

	group.tabs = asTabIds(group.tabs.filter((_, i) => i !== index));
	if (group.tabs.length === 0) {
		simplifyTabGroup(group, buildNodeParentMap(next.root), next);
	} else if (group.activeTabIndex >= group.tabs.length) {
		group.activeTabIndex = group.tabs.length - 1;
	}

	if (next.maximizedView === viewId) delete next.maximizedView;
	return next;
}

/** Append a new pane as a tab in the active group (or a new root when empty). */
export function addPaneToLayout(
	config: LayoutConfig,
	activeTabId: Id | null,
	newViewId: Id
): LayoutConfig {
	const next = cloneConfig(config);
	if (!next.root) {
		return { root: { tabs: [newViewId], activeTabIndex: 0 } };
	}

	const anchor =
		(activeTabId ? findTabGroupForViewId(next.root, activeTabId) : null) ??
		findFirstTabGroup(next.root);
	if (!anchor) return next;

	anchor.tabs = asTabIds([...anchor.tabs, newViewId]);
	anchor.activeTabIndex = anchor.tabs.length - 1;
	if (anchor.tabs.length > 1 && anchor.grouped === false) delete anchor.grouped;
	return next;
}

/** Split axis used by keyboard pane resize (`horizontal` = width). */
export type PaneSizeAxis = 'horizontal' | 'vertical';

/** Default keyboard resize step (fraction of split container). See ADR-0003. */
export const PANE_KEYBOARD_NUDGE_STEP = 0.05;

/** Which layout tree currently owns `viewId` (workspace root or a group inner layout). */
export interface LayoutScope {
	layout: LayoutConfig;
	groupId: string | null;
}

export function resolveLayoutScopeForView(
	outer: LayoutConfig,
	viewId: Id,
	getGroupLayout?: (groupId: string) => LayoutConfig | null | undefined,
	activeGroupViewId?: string | null
): LayoutScope | null {
	if (!outer.root) return null;
	if (findTabGroupForViewId(outer.root, viewId)) {
		return { layout: outer, groupId: null };
	}

	const candidates: string[] = [];
	if (activeGroupViewId) {
		candidates.push(activeGroupViewId);
		const plain = activeGroupViewId.replace(/^group:/, '');
		candidates.push(plain, `group:${plain}`);
	}

	for (const gid of candidates) {
		const inner = getGroupLayout?.(gid);
		if (inner?.root && findTabGroupForViewId(inner.root, viewId)) {
			return { layout: inner, groupId: gid };
		}
	}
	return null;
}

function edgeTabGroupInSubtree(root: NodeConfig, direction: PaneDirection): TabGroupConfig {
	if (nodeConfigType(root) === 'tabGroup') return root as TabGroupConfig;
	const split = root as SplitConfig;
	const isDirectionLeftOrUp = direction === 'left' || direction === 'up';
	const index = isDirectionLeftOrUp ? split.views.length - 1 : 0;
	return edgeTabGroupInSubtree(split.views[index]!, direction);
}

function findAdjacentPaneTabGroup(
	tabGroup: TabGroupConfig,
	direction: PaneDirection,
	nodeParentMap: ReturnType<typeof buildNodeParentMap>
): TabGroupConfig | null {
	const directionAxis = splitAxis(direction);
	const isDirectionLeftOrUp = direction === 'left' || direction === 'up';

	const walk = (child: NodeConfig): TabGroupConfig | null => {
		const parentData = nodeParentMap.get(child);
		if (!parentData) return null;

		if (parentData.parent.direction !== directionAxis) {
			return walk(parentData.parent);
		}

		const targetIndex = parentData.index + (isDirectionLeftOrUp ? -1 : 1);
		if (targetIndex < 0 || targetIndex >= parentData.parent.views.length) {
			return walk(parentData.parent);
		}

		return edgeTabGroupInSubtree(parentData.parent.views[targetIndex]!, direction);
	};

	const dest = walk(tabGroup);
	if (!dest || dest === tabGroup) return null;
	return dest;
}

/**
 * Spatial pane focus: activate the neighbor pane's current tab without moving tabs.
 * See ADR-0003.
 */
export function focusAdjacentPaneInLayout(
	config: LayoutConfig,
	activeTabId: Id,
	direction: PaneDirection
): Id | null {
	if (!config.root || (config.maximizedView && (config.maximizeMode ?? 'tab') === 'tab'))
		return null;

	const tabGroup = findTabGroupForViewId(config.root, activeTabId);
	if (!tabGroup) return null;

	const nodeParentMap = buildNodeParentMap(config.root);
	const dest = findAdjacentPaneTabGroup(tabGroup, direction, nodeParentMap);
	if (!dest) return null;

	return dest.tabs[dest.activeTabIndex] ?? dest.tabs[0] ?? null;
}

function moveSplitPoint(
	split: SplitConfig,
	index: number,
	ratio: number,
	options: LayoutOperationOptions = {}
): void {
	const { minWidthRatio, minHeightRatio } = resolveOptions(options);
	const minRatio = split.direction === 'horizontal' ? minWidthRatio : minHeightRatio;
	const min = (split.splitPoints[index - 1] ?? 0) + minRatio;
	const max = (split.splitPoints[index + 1] ?? 1) - minRatio;
	const clamped = Number(Math.min(Math.max(ratio, min), max).toFixed(4));
	if (clamped !== split.splitPoints[index]) split.splitPoints[index] = clamped;
}

function nudgePaneInSplit(
	split: SplitConfig,
	paneIndex: number,
	delta: number,
	options: LayoutOperationOptions
): boolean {
	const grow = delta > 0;
	const step = Math.abs(delta);
	if (paneIndex < split.views.length - 1) {
		const i = paneIndex;
		const current = split.splitPoints[i]!;
		moveSplitPoint(split, i, current + (grow ? step : -step), options);
		return true;
	}
	if (paneIndex > 0) {
		const i = paneIndex - 1;
		const current = split.splitPoints[i]!;
		moveSplitPoint(split, i, current + (grow ? -step : step), options);
		return true;
	}
	return false;
}

/** Nudge the active pane larger (`delta` > 0) or smaller along `axis`. See ADR-0003. */
export function nudgeActivePaneSizeInLayout(
	config: LayoutConfig,
	activeTabId: Id,
	axis: PaneSizeAxis,
	delta: number,
	options: LayoutOperationOptions = {}
): LayoutConfig | null {
	if (
		!config.root ||
		(config.maximizedView && (config.maximizeMode ?? 'tab') === 'tab') ||
		delta === 0
	)
		return null;

	const tabGroup = findTabGroupForViewId(config.root, activeTabId);
	if (!tabGroup) return null;

	const next = cloneConfig(config);
	const clonedGroup = findTabGroupForViewId(next.root!, activeTabId);
	if (!clonedGroup) return null;

	const nodeParentMap = buildNodeParentMap(next.root!);
	let child: NodeConfig = clonedGroup;

	while (true) {
		const parentData = nodeParentMap.get(child);
		if (!parentData) return null;

		if (parentData.parent.direction === axis) {
			const split = parentData.parent;
			if (!nudgePaneInSplit(split, parentData.index, delta, options)) return null;
			if (next.root) repairSplitPoints(next.root, options);
			return next;
		}

		child = parentData.parent;
	}
}

/**
 * Imperative operations a consumer can expose to a global shortcut catalog.
 * All methods read/write through the bound `LayoutHandleDeps`.
 */
export interface LayoutHandle {
	closeActiveTab(): void;
	splitActivePane(direction: PaneDirection): void;
	splitActivePaneFibonacci(): void;
	frameActive(): void;
	selectAdjacentTab(delta: -1 | 1): void;
	moveActiveTab(delta: -1 | 1): void;
	appendActivePane(): void;
	groupActivePaneGroup(): void;
	ungroupActivePaneGroup(): void;
	leaveActivePaneGroup(): void;
	getActivePaneTabId(): Id | null;
	focusActiveTab(): void;
	focusAdjacentPane(direction: PaneDirection): void;
	nudgeActivePaneSize(axis: PaneSizeAxis, delta: number): void;
}

export interface LayoutHandleDeps {
	getConfig: () => LayoutConfig;
	setConfig: (config: LayoutConfig) => void;
	getActiveTabId: () => Id | null;
	/** Focus bookkeeping for the newly created pane. */
	setActiveTabId?: (viewId: Id) => void;
	/** Renderer-provided focus side-effect (e.g. DOM focus in Web, Qt focus in svelte-qml). */
	focusView?: (id: Id) => void;
	closeTab: (viewId: Id) => void;
	/** Register a new view and return its id (used by split/append). */
	createPane?: () => Id | null;
	maxDepth?: number;
	minWidthRatio?: number;
	minHeightRatio?: number;
	getGroupLayout?: (groupId: string) => LayoutConfig | undefined | null;
	setGroupLayout?: (groupId: string, layout: LayoutConfig) => void;
	getActiveGroupViewId?: () => string | null;
	/** Live pane size for dissolve / leave-group. Defaults to 1024×620. */
	getPaneSize?: (paneId: Id) => { width: number; height: number } | null;
}

/**
 * Build a {@link LayoutHandle} over a layout's config accessors. Intended to be
 * registered with a shortcut root so global actions can drive the active pane.
 */
export function createLayoutHandle(deps: LayoutHandleDeps): LayoutHandle {
	const options: LayoutOperationOptions = {
		maxDepth: deps.maxDepth,
		minWidthRatio: deps.minWidthRatio,
		minHeightRatio: deps.minHeightRatio
	};

	const applySplit = (direction: PaneDirection) => {
		const id = deps.getActiveTabId();
		if (!id) return;
		const newViewId = deps.createPane?.() ?? null;
		if (!newViewId) return;
		const result = splitNewPaneInLayout(deps.getConfig(), id, direction, newViewId, options);
		if (!result.newViewId || result.config === deps.getConfig()) return;
		deps.setActiveTabId?.(result.newViewId);
		deps.setConfig(result.config);
		deps.focusView?.(result.newViewId);
	};

	const groupingTarget = () => {
		const viewId = deps.getActiveTabId();
		if (!viewId) return null;
		const scope = resolveLayoutScopeForView(
			deps.getConfig(),
			viewId,
			deps.getGroupLayout,
			deps.getActiveGroupViewId?.() ?? null
		);
		if (!scope?.layout.root) return null;
		const layout = cloneConfig(scope.layout);
		if (layout.root) ensureTabGroupIds(layout.root, scope.layout.root);
		const pane = findTabGroupForViewId(layout.root, viewId);
		if (!pane?.id) return null;
		const size = deps.getPaneSize?.(pane.id) ?? { width: 1024, height: 620 };
		return { viewId, groupId: scope.groupId, layout, paneId: pane.id, size };
	};

	return {
		getActivePaneTabId: () => deps.getActiveTabId(),
		closeActiveTab() {
			const id = deps.getActiveTabId();
			if (id) deps.closeTab(id);
		},
		splitActivePane(direction) {
			applySplit(direction);
		},
		splitActivePaneFibonacci() {
			const id = deps.getActiveTabId();
			if (!id) return;
			const newViewId = deps.createPane?.() ?? null;
			if (!newViewId) return;
			const result = splitFibonacciNewPaneInLayout(deps.getConfig(), id, newViewId, options);
			if (!result.newViewId || result.config === deps.getConfig()) return;
			deps.setActiveTabId?.(result.newViewId);
			deps.setConfig(result.config);
			deps.focusView?.(result.newViewId);
		},
		frameActive() {
			const id = deps.getActiveTabId();
			if (id) deps.setConfig(toggleMaximizedView(deps.getConfig(), id, 'pane'));
		},
		selectAdjacentTab(delta) {
			const id = deps.getActiveTabId();
			if (!id) return;
			const config = deps.getConfig();

			if (deps.getGroupLayout && deps.setGroupLayout) {
				const groupLayouts: Record<string, LayoutConfig> = {};
				for (const tabId of collectTabViewIds(config)) {
					const isPrefixed = tabId.startsWith(GROUP_VIEW_PREFIX);
					const groupId = isPrefixed ? tabId.slice(GROUP_VIEW_PREFIX.length) : tabId;
					const layout = deps.getGroupLayout(groupId) ?? deps.getGroupLayout(tabId);
					if (layout) {
						groupLayouts[groupId] = layout;
						groupLayouts[tabId] = layout;
					}
				}

				const result = selectAdjacentTabDrillingGroups(config, id, delta, groupLayouts, {
					activeGroupViewId: deps.getActiveGroupViewId?.() ?? null
				});
				if (result) {
					deps.setConfig(result.config);
					for (const [groupId, layout] of Object.entries(result.groupUpdates)) {
						deps.setGroupLayout(groupId, layout);
					}
					deps.setActiveTabId?.(result.focusViewId);
					deps.focusView?.(result.focusViewId);
					return;
				}
			}

			const next = selectAdjacentTabInLayout(config, id, delta);
			if (next !== config) deps.setConfig(next);
		},
		moveActiveTab(delta) {
			const id = deps.getActiveTabId();
			if (!id) return;
			const next = moveActiveTabInLayout(deps.getConfig(), id, delta);
			if (next !== deps.getConfig()) deps.setConfig(next);
		},
		appendActivePane() {
			const id = deps.getActiveTabId();
			const newViewId = deps.createPane?.() ?? null;
			if (!newViewId) return;
			const next = addPaneToLayout(deps.getConfig(), id, newViewId);
			if (next === deps.getConfig()) return;
			deps.setActiveTabId?.(newViewId);
			deps.setConfig(next);
			deps.focusView?.(newViewId);
		},
		groupActivePaneGroup() {
			const target = groupingTarget();
			if (!target) return;
			const next = groupPaneGrouping(target.layout, target.paneId, {
				paneWidth: target.size.width,
				paneHeight: target.size.height
			});
			if (!next) return;
			if (target.groupId && deps.setGroupLayout) deps.setGroupLayout(target.groupId, next);
			else deps.setConfig(next);
		},
		ungroupActivePaneGroup() {
			const target = groupingTarget();
			if (!target) return;
			const next = ungroupPaneGrouping(target.layout, target.paneId, {
				paneWidth: target.size.width,
				paneHeight: target.size.height
			});
			if (!next) return;
			if (target.groupId && deps.setGroupLayout) deps.setGroupLayout(target.groupId, next);
			else deps.setConfig(next);
		},
		leaveActivePaneGroup() {
			const target = groupingTarget();
			if (!target) return;
			const next = leavePaneGroup(target.layout, target.paneId, {
				paneWidth: target.size.width,
				paneHeight: target.size.height
			});
			if (!next) return;
			if (target.groupId && deps.setGroupLayout) deps.setGroupLayout(target.groupId, next);
			else deps.setConfig(next);
			deps.setActiveTabId?.(target.viewId);
			deps.focusView?.(target.viewId);
		},
		focusActiveTab() {
			const id = deps.getActiveTabId();
			if (id) deps.focusView?.(id);
		},
		focusAdjacentPane(direction) {
			const id = deps.getActiveTabId();
			if (!id) return;
			const scope = resolveLayoutScopeForView(
				deps.getConfig(),
				id,
				deps.getGroupLayout,
				deps.getActiveGroupViewId?.() ?? null
			);
			if (!scope) return;
			const focusId = focusAdjacentPaneInLayout(scope.layout, id, direction);
			if (!focusId) return;
			deps.setActiveTabId?.(focusId);
			deps.focusView?.(focusId);
		},
		nudgeActivePaneSize(axis, delta) {
			const id = deps.getActiveTabId();
			if (!id) return;
			const scope = resolveLayoutScopeForView(
				deps.getConfig(),
				id,
				deps.getGroupLayout,
				deps.getActiveGroupViewId?.() ?? null
			);
			if (!scope) return;
			const options: LayoutOperationOptions = {
				maxDepth: deps.maxDepth,
				minWidthRatio: deps.minWidthRatio,
				minHeightRatio: deps.minHeightRatio
			};
			const next = nudgeActivePaneSizeInLayout(scope.layout, id, axis, delta, options);
			if (!next || next === scope.layout) return;
			if (scope.groupId && deps.setGroupLayout) {
				deps.setGroupLayout(scope.groupId, next);
			} else {
				deps.setConfig(next);
			}
		}
	};
}

