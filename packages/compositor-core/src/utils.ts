// Pure-TS, QV4-safe (ES2020) layout config utilities (ADR-0012).
// Zero DOM, CSS, or Svelte imports so it runs unchanged in Web and svelte-qml.

import {
	DEFAULT_MIN_HEIGHT_RATIO,
	DEFAULT_MIN_WIDTH_RATIO,
	type Id,
	type LayoutConfig,
	type NodeConfig,
	type ParentEntry,
	type SplitConfig,
	type TabGroupConfig
} from './types.ts';

let nextAutoPaneSeq = 0;

/**
 * Assign stable non-empty `id`s to every `TabGroupConfig` leaf in `root` that
 * lacks one (or collides with a duplicate). When `prevRoot` is provided, reuse
 * a previous pane's `id` whenever it shares the most tab IDs with the group.
 */
export function ensureTabGroupIds(root: NodeConfig | undefined, prevRoot?: NodeConfig): void {
	if (!root) return;

	const usedIds = new Set<string>();
	const collectIds = (node: NodeConfig) => {
		if (nodeConfigType(node) === 'split') {
			for (const child of (node as SplitConfig).views) collectIds(child);
			return;
		}
		const group = node as TabGroupConfig;
		if (typeof group.id === 'string' && group.id.length > 0) {
			usedIds.add(group.id);
		}
	};
	collectIds(root);

	const prevCandidates: { id: Id; tabs: Set<Id>; claimed: boolean }[] = [];
	if (prevRoot) {
		const collectPrev = (node: NodeConfig) => {
			if (nodeConfigType(node) === 'split') {
				for (const child of (node as SplitConfig).views) collectPrev(child);
				return;
			}
			const group = node as TabGroupConfig;
			if (typeof group.id === 'string' && group.id.length > 0) {
				prevCandidates.push({ id: group.id, tabs: new Set(group.tabs), claimed: false });
			}
		};
		collectPrev(prevRoot);
	}

	const seenInThisPass = new Set<string>();

	const claimPrev = (group: TabGroupConfig): Id | null => {
		let best: { id: Id; tabs: Set<Id>; claimed: boolean } | null = null;
		let bestScore = 0;
		for (const candidate of prevCandidates) {
			if (candidate.claimed || seenInThisPass.has(candidate.id)) continue;
			let score = 0;
			for (const tabId of group.tabs) {
				if (candidate.tabs.has(tabId)) score++;
			}
			if (score > bestScore) {
				bestScore = score;
				best = candidate;
			}
		}
		if (best) {
			best.claimed = true;
			return best.id;
		}
		return null;
	};

	const walk = (node: NodeConfig) => {
		if (nodeConfigType(node) === 'split') {
			for (const child of (node as SplitConfig).views) walk(child);
			return;
		}
		const group = node as TabGroupConfig;
		if (typeof group.id === 'string' && group.id.length > 0 && !seenInThisPass.has(group.id)) {
			seenInThisPass.add(group.id);
			usedIds.add(group.id);
			// Mark matching previous candidate as claimed so another group cannot reuse it.
			for (const candidate of prevCandidates) {
				if (candidate.id === group.id) candidate.claimed = true;
			}
			return;
		}

		const reused = claimPrev(group);
		if (reused) {
			group.id = reused;
		} else {
			let id: string;
			do {
				nextAutoPaneSeq += 1;
				id = `hl-pane-${nextAutoPaneSeq}`;
			} while (usedIds.has(id));
			group.id = id as Id;
		}
		usedIds.add(group.id);
		seenInThisPass.add(group.id);
	};

	walk(root);
}

/// Remove a tab group that has become empty, then collapse any resulting
/// single-child splits up the tree.
export function simplifyTabGroup(
	tabGroup: TabGroupConfig,
	nodeParentMap: Map<NodeConfig, ParentEntry>,
	config: LayoutConfig
) {
	if (tabGroup.tabs.length > 0) return;

	const parent = nodeParentMap.get(tabGroup);
	if (!parent) {
		config.root = undefined;
		return;
	}

	parent.parent.views.splice(parent.index, 1);
	parent.parent.splitPoints.splice(Math.min(parent.index, parent.parent.splitPoints.length - 1), 1);

	/// Remove a split that has collapsed, then collapse any resulting
	/// single-child splits up the tree. A split can reach zero views when its
	/// last child is removed (e.g. an inspector band); splice it out of its
	/// parent rather than writing `undefined` into the tree.
	const simplifySplit = (split: SplitConfig) => {
		if (split.views.length > 1) return;
		const splitParent = nodeParentMap.get(split);
		if (split.views.length === 0) {
			if (splitParent) {
				splitParent.parent.views.splice(splitParent.index, 1);
				splitParent.parent.splitPoints.splice(
					Math.min(splitParent.index, splitParent.parent.splitPoints.length - 1),
					1
				);
				simplifySplit(splitParent.parent);
			} else {
				config.root = undefined;
			}
			return;
		}
		const only = split.views[0]!;
		if (splitParent) {
			splitParent.parent.views[splitParent.index] = only;
			simplifySplit(splitParent.parent);
		} else {
			config.root = only;
		}
	};

	simplifySplit(parent.parent);
}

/// returns 'split' if the config is a SplitConfig, or 'tabGroup' if it's a TabGroupConfig
export function nodeConfigType(config: NodeConfig): 'split' | 'tabGroup' {
	if ('splitPoints' in config) {
		return 'split';
	} else {
		return 'tabGroup';
	}
}

export function buildNodeParentMap(root: NodeConfig): Map<NodeConfig, ParentEntry> {
	const map = new Map<NodeConfig, ParentEntry>();

	function walk(node: NodeConfig, parent: ParentEntry | null = null) {
		if (parent) map.set(node, parent);
		if (nodeConfigType(node) === 'split') {
			const split = node as SplitConfig;
			for (let i = 0; i < split.views.length; i++) {
				walk(split.views[i]!, { parent: split, index: i });
			}
		}
	}

	walk(root);
	return map;
}

/// returns true if the two configs are equivalent (i.e. they represent the same layout), false otherwise
export function areConfigsEquivalent(config1: LayoutConfig, config2: LayoutConfig): boolean {
	if (config1.maximizedView !== config2.maximizedView) return false;
	if (config1.maximizeMode !== config2.maximizeMode) return false;
	if ((config1.root === undefined) !== (config2.root === undefined)) return false;
	const popouts1 = [...(config1.popouts ?? [])].sort();
	const popouts2 = [...(config2.popouts ?? [])].sort();
	if (popouts1.length !== popouts2.length) return false;
	for (let i = 0; i < popouts1.length; i++) {
		if (popouts1[i] !== popouts2[i]) return false;
	}

	const areNodeConfigsEquivalent = (node1: NodeConfig, node2: NodeConfig): boolean => {
		const node_type = nodeConfigType(node1);
		if (node_type !== nodeConfigType(node2)) return false;
		return node_type === 'split'
			? areSplitConfigsEquivalent(node1 as SplitConfig, node2 as SplitConfig)
			: areTabGroupConfigsEquivalent(node1 as TabGroupConfig, node2 as TabGroupConfig);
	};

	const areSplitConfigsEquivalent = (split1: SplitConfig, split2: SplitConfig): boolean => {
		if (split1.direction !== split2.direction) return false;
		if (split1.splitPoints.length !== split2.splitPoints.length) return false;
		for (let i = 0; i < split1.splitPoints.length; i++) {
			if (split1.splitPoints[i] !== split2.splitPoints[i]) return false;
		}
		if (split1.views.length !== split2.views.length) return false;
		for (let i = 0; i < split1.views.length; i++) {
			if (!areNodeConfigsEquivalent(split1.views[i]!, split2.views[i]!)) return false;
		}
		return true;
	};

	const areTabGroupConfigsEquivalent = (
		tabGroup1: TabGroupConfig,
		tabGroup2: TabGroupConfig
	): boolean => {
		if (tabGroup1.id && tabGroup2.id && tabGroup1.id !== tabGroup2.id) return false;
		if ((tabGroup1.locked ?? false) !== (tabGroup2.locked ?? false)) return false;
		if ((tabGroup1.grouped !== false) !== (tabGroup2.grouped !== false)) return false;
		if (tabGroup1.activeTabIndex !== tabGroup2.activeTabIndex) return false;
		if (tabGroup1.tabs.length !== tabGroup2.tabs.length) return false;
		for (let i = 0; i < tabGroup1.tabs.length; i++) {
			if (tabGroup1.tabs[i] !== tabGroup2.tabs[i]) return false;
		}
		return true;
	};

	if (config1.root === undefined) return true;

	return areNodeConfigsEquivalent(config1.root, config2.root!);
}

function copyLayoutActivation(dst: LayoutConfig, src: LayoutConfig) {
	if (src.maximizedView) dst.maximizedView = src.maximizedView;
	else delete dst.maximizedView;
	if (src.maximizeMode) dst.maximizeMode = src.maximizeMode;
	else delete dst.maximizeMode;
}

/**
 * Copy tab activation and in-group tab order from `src` onto `dst` when the two
 * trees match structurally. Tabs may be reordered inside the same group; a tab
 * moving to another group is a shape change and returns false.
 * Mutates `dst` in place, including `maximizedView` / `maximizeMode`.
 */
export function mirrorActiveTabIndices(dst: LayoutConfig, src: LayoutConfig): boolean {
	if ((src.root === undefined) !== (dst.root === undefined)) return false;
	if (!src.root || !dst.root) {
		copyLayoutActivation(dst, src);
		return true;
	}

	const mirrorNodes = (from: NodeConfig, to: NodeConfig): boolean => {
		const fromType = nodeConfigType(from);
		const toType = nodeConfigType(to);
		if (fromType !== toType) return false;

		if (fromType === 'tabGroup') {
			const fromGroup = from as TabGroupConfig;
			const toGroup = to as TabGroupConfig;
			if ((fromGroup.locked ?? false) !== (toGroup.locked ?? false)) return false;
			if ((fromGroup.grouped !== false) !== (toGroup.grouped !== false)) return false;
			if (fromGroup.tabs.length !== toGroup.tabs.length) return false;
			const liveIds = new Set(toGroup.tabs);
			if (liveIds.size !== toGroup.tabs.length) return false;
			for (const id of fromGroup.tabs) {
				if (!liveIds.has(id)) return false;
			}
			for (let i = 0; i < fromGroup.tabs.length; i++) {
				toGroup.tabs[i] = fromGroup.tabs[i]!;
			}
			if (fromGroup.id && !toGroup.id) toGroup.id = fromGroup.id;
			toGroup.activeTabIndex = fromGroup.activeTabIndex;
			return true;
		}

		const fromSplit = from as SplitConfig;
		const toSplit = to as SplitConfig;
		if (fromSplit.direction !== toSplit.direction) return false;
		if (fromSplit.splitPoints.length !== toSplit.splitPoints.length) return false;
		for (let i = 0; i < fromSplit.splitPoints.length; i++) {
			if (fromSplit.splitPoints[i] !== toSplit.splitPoints[i]) return false;
		}
		if (fromSplit.views.length !== toSplit.views.length) return false;
		for (let i = 0; i < fromSplit.views.length; i++) {
			if (!mirrorNodes(fromSplit.views[i]!, toSplit.views[i]!)) return false;
		}
		return true;
	};

	if (!mirrorNodes(src.root, dst.root)) return false;
	copyLayoutActivation(dst, src);
	return true;
}

export interface ValidateConfigOptions {
	/** Minimum allowed pane width as a fraction of its split container. Default: DEFAULT_MIN_WIDTH_RATIO */
	minWidthRatio?: number;
	/** Minimum allowed pane height as a fraction of its split container. Default: DEFAULT_MIN_HEIGHT_RATIO */
	minHeightRatio?: number;
}

/// Validates a LayoutConfig against a views map.
/// Throws an Error if the config is invalid.
/// Pass the same minWidthRatio / minHeightRatio you use for HorizonLayout so that
/// split-point constraints are checked with the same thresholds.
export function validateConfig<V>(
	config: LayoutConfig,
	views: ReadonlyMap<Id, V>,
	options: ValidateConfigOptions = {}
) {
	const { minWidthRatio = DEFAULT_MIN_WIDTH_RATIO, minHeightRatio = DEFAULT_MIN_HEIGHT_RATIO } =
		options;

	if (config.maximizedView && !views.get(config.maximizedView)) {
		throw new Error(`unknown maximizedView id "${config.maximizedView}"`);
	}

	for (const id of config.popouts ?? []) {
		if (!views.get(id)) throw new Error(`unknown popout id "${id}"`);
	}

	if (!config.root) return;

	const seenIds = new Set<Id>();

	const validateTabGroup = (tabGroup: TabGroupConfig) => {
		if (tabGroup.id !== undefined && (typeof tabGroup.id !== 'string' || tabGroup.id.length === 0)) {
			throw new Error('tabGroup.id must be a non-empty string');
		}
		if (tabGroup.activeTabIndex < 0 || tabGroup.activeTabIndex >= tabGroup.tabs.length) {
			throw new Error('activeTabIndex out of range');
		}
		if (tabGroup.grouped !== undefined && typeof tabGroup.grouped !== 'boolean') {
			throw new Error('tabGroup.grouped must be a boolean');
		}
		if (tabGroup.grouped === false && tabGroup.tabs.length !== 1) {
			throw new Error('ungrouped panes must hold exactly one tab');
		}
		for (const id of tabGroup.tabs) {
			if (!views.get(id)) throw new Error(`unknown tab id "${id}"`);
			if (seenIds.has(id)) throw new Error(`duplicate tab id "${id}"`);
			seenIds.add(id);
		}
	};

	const validateSplit = (split: SplitConfig) => {
		if (split.splitPoints.length !== split.views.length - 1) {
			throw new Error('splitPoints.length must equal views.length - 1');
		}
		const minRatio = split.direction === 'horizontal' ? minWidthRatio : minHeightRatio;
		for (let i = 0; i < split.splitPoints.length; i++) {
			const point = split.splitPoints[i]!;
			const prev = split.splitPoints[i - 1] ?? 0;
			if (point < prev + minRatio || point > 1 - minRatio) {
				throw new Error('splitPoints violate minRatio constraints');
			}
		}
		for (const child of split.views) {
			validateNode(child);
		}
	};

	const validateNode = (node: NodeConfig) =>
		nodeConfigType(node) === 'split'
			? validateSplit(node as SplitConfig)
			: validateTabGroup(node as TabGroupConfig);

	validateNode(config.root);
}

function parseNodeConfig(object: unknown, path: string): NodeConfig {
	try {
		return parseSplitConfig(object, path);
	} catch {
		return parseTabGroupConfig(object, path);
	}
}

function parseSplitConfig(object: unknown, path: string): SplitConfig {
	if (typeof object !== 'object' || object === null) throw new Error(`${path}: expected an object`);
	const obj = object as Record<string, unknown>;
	const { direction, views, splitPoints } = obj;
	if (direction !== 'horizontal' && direction !== 'vertical')
		throw new Error(`${path}.direction: expected "horizontal" or "vertical"`);
	if (!Array.isArray(views) || views.length < 2)
		throw new Error(`${path}.views: expected an array of at least 2 elements`);
	if (!Array.isArray(splitPoints) || splitPoints.length < 1)
		throw new Error(`${path}.splitPoints: expected a non-empty array`);
	for (let i = 0; i < splitPoints.length; i++) {
		if (typeof splitPoints[i] !== 'number')
			throw new Error(`${path}.splitPoints[${i}]: expected a number`);
	}
	return {
		direction,
		views: views.map((v, i) => parseNodeConfig(v, `${path}.views[${i}]`)) as [
			NodeConfig,
			NodeConfig,
			...NodeConfig[]
		],
		splitPoints: [...splitPoints] as [number, ...number[]]
	};
}

function parseTabGroupConfig(object: unknown, path: string): TabGroupConfig {
	if (typeof object !== 'object' || object === null) throw new Error(`${path}: expected an object`);
	const { id, tabs, activeTabIndex, locked, grouped } = object as Record<string, unknown>;
	if (id !== undefined && (typeof id !== 'string' || id.length === 0))
		throw new Error(`${path}.id: expected a non-empty string`);
	if (!Array.isArray(tabs) || tabs.length < 1)
		throw new Error(`${path}.tabs: expected a non-empty array`);
	if (typeof activeTabIndex !== 'number')
		throw new Error(`${path}.activeTabIndex: expected a number`);
	if (locked !== undefined && typeof locked !== 'boolean')
		throw new Error(`${path}.locked: expected a boolean`);
	if (grouped !== undefined && typeof grouped !== 'boolean')
		throw new Error(`${path}.grouped: expected a boolean`);
	if (grouped === false && tabs.length !== 1)
		throw new Error(`${path}.grouped: ungrouped panes must hold exactly one tab`);
	return {
		...(typeof id === 'string' ? { id: parseId(id, `${path}.id`) } : {}),
		tabs: tabs.map((t, i) => parseId(t, `${path}.tabs[${i}]`)) as [Id, ...Id[]],
		activeTabIndex,
		...(typeof locked === 'boolean' ? { locked } : {}),
		...(grouped === false ? { grouped: false } : {})
	};
}

function parseId(object: unknown, path: string): Id {
	if (!object || typeof object !== 'string')
		throw new Error(`${path}: expected a non-empty string`);
	return object;
}

/// Parses an unknown value (e.g. from JSON.parse) into a LayoutConfig,
/// throwing an error if the value does not match the expected shape.
export function parseLayoutConfig(object: unknown): LayoutConfig {
	if (typeof object !== 'object' || object === null) throw new Error('root: expected an object');
	const { root, maximizedView, maximizeMode, popouts } = object as Record<string, unknown>;
	const result: LayoutConfig = {};
	if (root != null) result.root = parseNodeConfig(root, 'config.root');
	if (maximizedView != null) result.maximizedView = parseId(maximizedView, 'config.maximizedView');
	if (maximizeMode === 'tab' || maximizeMode === 'pane') result.maximizeMode = maximizeMode;
	if (Array.isArray(popouts) && popouts.length > 0)
		result.popouts = popouts.map((p, i) => parseId(p, `config.popouts[${i}]`));
	return result;
}

/// returns a deep clone of the given config
export function cloneConfig(config: LayoutConfig): LayoutConfig {
	const cloneNodeConfig = (node: NodeConfig): NodeConfig => {
		return nodeConfigType(node) === 'split'
			? cloneSplitConfig(node as SplitConfig)
			: cloneTabGroupConfig(node as TabGroupConfig);
	};

	const cloneSplitConfig = (split: SplitConfig): SplitConfig => {
		return {
			direction: split.direction,
			views: split.views.map(cloneNodeConfig) as [NodeConfig, NodeConfig, ...NodeConfig[]],
			splitPoints: [...split.splitPoints] as [number, ...number[]]
		};
	};

	const cloneTabGroupConfig = (tabGroup: TabGroupConfig): TabGroupConfig => {
		return {
			...(tabGroup.id ? { id: tabGroup.id } : {}),
			tabs: [...tabGroup.tabs] as [Id, ...Id[]],
			activeTabIndex: tabGroup.activeTabIndex,
			...(typeof tabGroup.locked === 'boolean' ? { locked: tabGroup.locked } : {}),
			...(tabGroup.grouped === false ? { grouped: false } : {})
		};
	};

	return {
		...(config.root ? { root: cloneNodeConfig(config.root) } : {}),
		...(config.maximizedView ? { maximizedView: config.maximizedView } : {}),
		...(config.maximizeMode ? { maximizeMode: config.maximizeMode } : {}),
		...(config.popouts && config.popouts.length > 0 ? { popouts: [...config.popouts] } : {})
	};
}

