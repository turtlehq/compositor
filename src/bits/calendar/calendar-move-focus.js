import { cellPlain, samePlain } from './date-math.js';

/** @param {{ year: number, month: number, day: number }} date */
export function cellKey(date) {
	return `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
}

/**
 * @param {Array<{ year: number, month: number, day: number }>} grid
 * @param {{ year: number, month: number, day: number }} current
 * @param {'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'} direction
 * @param {(date: { year: number, month: number, day: number }) => boolean} [isUnavailable]
 */
export function moveFocusInGrid(grid, current, direction, isUnavailable) {
	if (!grid.length) return current;
	let idx = grid.findIndex((c) => samePlain(cellPlain(c), current));
	if (idx < 0) idx = 0;

	const delta =
		direction === 'ArrowLeft'
			? -1
			: direction === 'ArrowRight'
				? 1
				: direction === 'ArrowUp'
					? -7
					: 7;

	let nextIdx = idx + delta;
	nextIdx = Math.max(0, Math.min(grid.length - 1, nextIdx));

	const unavailable = isUnavailable ?? (() => false);
	let guard = 0;
	while (guard < grid.length && unavailable(cellPlain(grid[nextIdx]))) {
		nextIdx += delta > 0 ? 1 : -1;
		if (nextIdx < 0 || nextIdx >= grid.length) {
			return current;
		}
		guard++;
	}

	return cellPlain(grid[nextIdx]);
}