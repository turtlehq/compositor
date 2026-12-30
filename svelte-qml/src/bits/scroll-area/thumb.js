/** The smallest a thumb gets, however much there is to scroll. */
const MIN = 18;

/**
 * How long the thumb is and where it starts in its bar.
 * @param {{ view: number, content: number, at: number, length: number, start: number, end: number }} bar
 *   `at` is how far it is scrolled, `length` the bar's, `start` and `end` its padding
 */
export function placeThumb({ view, content, at, length, start, end }) {
	const room = Math.max(0, length - start - end);
	const max = content - view;
	if (max <= 0 || view <= 0 || room <= 0) return { size: 0, offset: start };
	const size = Math.min(room, Math.max(MIN, (view / content) * room));
	return { size, offset: start + (Math.max(0, Math.min(max, at)) / max) * (room - size) };
}

/** How far to scroll for the thumb to start at `offset`. */
export function scrollFor(offset, bar) {
	const max = Math.max(0, bar.content - bar.view);
	const { size } = placeThumb(bar);
	const free = bar.length - bar.start - bar.end - size;
	return free <= 0 ? 0 : Math.max(0, Math.min(1, (offset - bar.start) / free)) * max;
}
