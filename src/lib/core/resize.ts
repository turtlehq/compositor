// Pure-TS, QV4-safe (ES2020) split resize decisions (ADR-0012).
// Zero DOM, CSS, or Svelte imports so it runs unchanged in Web and svelte-qml.

import type { ResizerRect } from './rectSolver.ts';
import {
	DEFAULT_MIN_HEIGHT_RATIO,
	DEFAULT_MIN_WIDTH_RATIO,
	type SplitConfig
} from './types.ts';

/** Round a split ratio to 4 decimal places (matches HorizonLayout precision). */
export function roundSplitRatio(ratio: number): number {
	return Number(ratio.toFixed(4));
}

/** Clamp a split ratio to `[min, max]` and round to 4 decimal places. */
export function clampSplitRatio(ratio: number, min: number, max: number): number {
	return roundSplitRatio(Math.min(Math.max(ratio, min), max));
}

/**
 * Neighbor-relative ratio bounds for `split.splitPoints[index]` using
 * minimum width/height ratio floors.
 */
export function splitBoundsForIndex(
	split: SplitConfig,
	index: number,
	minWidthRatio: number = DEFAULT_MIN_WIDTH_RATIO,
	minHeightRatio: number = DEFAULT_MIN_HEIGHT_RATIO
): { min: number; max: number } {
	const minRatio = split.direction === 'horizontal' ? minWidthRatio : minHeightRatio;
	const min = (split.splitPoints[index - 1] ?? 0) + minRatio;
	const max = (split.splitPoints[index + 1] ?? 1) - minRatio;
	return { min, max };
}

/**
 * Convert a stage-local pointer position along the resizer's axis into a
 * clamped, rounded split ratio.
 */
export function pointerToSplitRatio(
	resizer: ResizerRect,
	posInStage: number,
	gap: number
): number {
	const isHoriz = resizer.direction === 'horizontal';
	const n = resizer.split.views.length;
	const total = isHoriz ? resizer.splitRect.w : resizer.splitRect.h;
	const avail = Math.max(1, total - gap * (n - 1));
	const posInSplit = posInStage - (isHoriz ? resizer.splitRect.x : resizer.splitRect.y);
	const raw = (posInSplit - resizer.index * gap - gap / 2) / avail;
	return clampSplitRatio(raw, resizer.minRatio, resizer.maxRatio);
}

/**
 * Compute the equalized midpoint ratio between neighboring split points
 * (or `0`/`1` edges), clamped to the resizer's pixel-aware bounds.
 */
export function equalizeSplitRatio(resizer: ResizerRect): number {
	const midpoint =
		((resizer.split.splitPoints[resizer.index - 1] ?? 0) +
			(resizer.split.splitPoints[resizer.index + 1] ?? 1)) /
		2;
	return clampSplitRatio(midpoint, resizer.minRatio, resizer.maxRatio);
}

/**
 * Nudge a resizer's current split ratio by `delta`, clamped to its bounds.
 */
export function nudgeSplitRatio(resizer: ResizerRect, delta: number): number {
	const current = resizer.split.splitPoints[resizer.index]!;
	return clampSplitRatio(current + delta, resizer.minRatio, resizer.maxRatio);
}

/**
 * Clamp and apply `ratio` onto `split.splitPoints[index]`, reporting whether
 * the stored ratio actually changed.
 */
export function applySplitRatio(
	split: SplitConfig,
	index: number,
	ratio: number,
	bounds: { min: number; max: number }
): { ratio: number; changed: boolean } {
	const clamped = clampSplitRatio(ratio, bounds.min, bounds.max);
	const changed = clamped !== split.splitPoints[index];
	if (changed) split.splitPoints[index] = clamped;
	return { ratio: clamped, changed };
}

