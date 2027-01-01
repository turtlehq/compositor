/**
 * Starting layouts for `compositorMode: 'tiling'` (desktop envelope — not Surface projections).
 *
 * Zed reference: two editor columns, shared bottom terminal dock, ~70/30 vertical split.
 */

import type { Id, LayoutConfig, SplitConfig, TabGroupConfig } from '$lib/types.js';
import { nodeConfigType } from '$lib/utils.js';

export type LayoutPresetId = 'empty' | 'zed-like';

export interface LayoutPresetEntry {
	id: LayoutPresetId;
	label: string;
	description: string;
	/** Product reference for the chooser card. */
	reference?: string;
}

export const LAYOUT_PRESET_CATALOG: readonly LayoutPresetEntry[] = [
	{
		id: 'empty',
		label: 'Empty',
		description: 'One pane with the surface picker — you place everything.'
	},
	{
		id: 'zed-like',
		label: 'Split editors + dock',
		description: 'Two editor columns over a full-width terminal strip.',
		reference: 'Zed-like'
	}
];

/** Pure tree: editors side-by-side, terminal docked below. */
/** Second editor tab id from a `zedLikeLayoutConfig` tree (demo host). */
export function zedLikeRightTabId(config: LayoutConfig): Id | undefined {
	const root = config.root;
	if (!root || nodeConfigType(root) !== 'split') return undefined;
	const editors = (root as SplitConfig).views[0];
	if (!editors || nodeConfigType(editors) !== 'split') return undefined;
	const right = (editors as SplitConfig).views[1];
	if (!right || nodeConfigType(right) !== 'tabGroup') return undefined;
	return (right as TabGroupConfig).tabs[0];
}

export function zedLikeLayoutConfig(leftTab: Id, rightTab: Id, dockTab: Id): LayoutConfig {
	return {
		root: {
			direction: 'vertical',
			views: [
				{
					direction: 'horizontal',
					views: [
						{ tabs: [leftTab], activeTabIndex: 0 },
						{ tabs: [rightTab], activeTabIndex: 0 }
					],
					splitPoints: [0.5]
				},
				{ tabs: [dockTab], activeTabIndex: 0 }
			],
			splitPoints: [0.72]
		}
	};
}

export function defaultLayoutPresetForMode(_mode: 'tiling'): LayoutPresetId {
	return 'zed-like';
}

// ── Stage demo (LayoutConfig + opaque tab ids) ───────────────────────────────

export function buildDemoLayoutForPreset(
	preset: LayoutPresetId,
	createPane: () => Id
): { config: LayoutConfig; activeView: Id } {
	if (preset === 'empty') {
		const id = createPane();
		return {
			config: { root: { tabs: [id], activeTabIndex: 0 } },
			activeView: id
		};
	}

	const rightId = createPane();
	return {
		config: zedLikeLayoutConfig('editor', rightId, 'terminal'),
		activeView: 'editor'
	};
}
