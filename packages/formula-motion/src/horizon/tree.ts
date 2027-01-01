import { createMotionTree } from '../motion/tree.ts'
import { formula } from '../motion/types.ts'
import type { MotionTree, ResolvedMotionLeaf, ResolveOptions } from '../motion/types.ts'

/**
 * Horizon's full animation tree, replicated with formula-valued fields.
 * `tabsOut.durationMs` derives from its parent's duration via formula-core.
 */
export const horizonAnimationTree: MotionTree = createMotionTree({
	global: {
		enabled: true,
		durationMs: 280,
		curve: 'outExpo',
		style: 'slide',
		minRatio: 1,
		pointerOnly: false,
	},
	panes: {
		parent: 'global',
		durationMs: 280,
		curve: 'springLayout',
		style: 'slide',
		pointerOnly: true,
	},
	panesIn: {
		parent: 'panes',
		style: 'slidefade',
		minRatio: 0.16,
		reduced: 'disable',
	},
	panesMove: {
		parent: 'panes',
		style: 'slide',
		minRatio: 1,
		reduced: 'disable',
	},
	panesOut: {
		parent: 'panes',
		durationMs: 150,
		curve: 'outExpo',
		style: 'popin',
		minRatio: 0.96,
		reduced: 'disable',
	},
	tabs: {
		parent: 'global',
		durationMs: 170,
		curve: 'tab',
		style: 'slide',
	},
	tabsIn: {
		parent: 'tabs',
		style: 'popin',
		minRatio: 0.88,
		reduced: 'disable',
	},
	tabsMove: {
		parent: 'tabs',
		curve: 'tab',
		style: 'slide',
		minRatio: 1,
		reduced: 'disable',
	},
	tabsOut: {
		parent: 'tabs',
		durationMs: formula('$round($mul($durationMs, 0.8))'),
		style: 'popin',
		minRatio: 0.86,
		reduced: 'disable',
	},
	overlays: {
		parent: 'global',
		durationMs: 200,
		curve: 'layout',
		style: 'popin',
		minRatio: 0.95,
		pointerOnly: false,
	},
	overlaysIn: {
		parent: 'overlays',
		durationMs: 200,
	},
	overlaysOut: {
		parent: 'overlays',
		durationMs: 150,
	},
	workspaces: {
		parent: 'global',
		durationMs: 240,
		curve: 'layout',
		style: 'slidefade',
		minRatio: 0.2,
		pointerOnly: true,
		reduced: 'disable',
	},
	fadeSwitch: {
		parent: 'global',
		durationMs: 150,
		curve: 'outExpo',
		style: 'fade',
		minRatio: 1,
		pointerOnly: false,
	},
})

export type HorizonAnimationSpec = Omit<ResolvedMotionLeaf, 'reduced'>

/** Horizon-compatible `resolveAnimationLeaf(leaf, motion, cause)` via the formula tree. */
export function resolveHorizonAnimationLeaf(
	leaf: string,
	motion: 'full' | 'reduced' | 'none',
	cause: 'pointer' | 'keyboard' = 'pointer',
	overrides?: ResolveOptions['overrides']
): HorizonAnimationSpec {
	const res = horizonAnimationTree.resolve(leaf, { motion, cause, overrides })
	return {
		leaf: res.leaf,
		enabled: res.enabled,
		durationMs: res.durationMs,
		curve: res.curve,
		style: res.style,
		minRatio: res.minRatio,
		pointerOnly: res.pointerOnly,
	}
}
