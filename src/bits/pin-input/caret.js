/**
 * Which characters are selected once the caret is at `start`. On a digit that is there, the
 * digit itself, so that typing replaces it. After the last one, nothing, to add another.
 * The same rule as Bits UI's.
 *
 * @param {{ start: number, end: number }} at where the caret is now
 * @param {{ start: number, end: number } | null} before where it was
 * @param {number} length how many characters there are
 * @param {number} max how many there can be
 */
export function settleCaret(at, before, length, max) {
	const { start, end } = at;
	if (!length || start !== end || (start === length && length < max)) return { start, end };
	if (start === 0) return { start: 0, end: 1 };
	if (start === max) return { start: max - 1, end: max };
	// Going left from a selected digit leaves the caret before it: the one to its left is next.
	const adding = before && before.start === before.end && before.start < max;
	const back = before && start < before.end && !adding ? 1 : 0;
	return { start: start - back, end: start - back + 1 };
}

/**
 * What the field holds once the text that was just put in it went through `change`.
 *
 * @param {string} before what it held
 * @param {string} now what it holds, with the new text in it
 * @param {{ start: number, end: number }} at what was selected in `before`
 * @param {(pasted: string) => string} change
 */
export function changePasted(before, now, at, change) {
	let head = before.slice(0, at.start);
	let tail = before.slice(at.end);
	// Something else filled it in, such as a password manager.
	if (!now.startsWith(head) || !now.endsWith(tail) || now.length < head.length + tail.length) head = tail = '';
	const added = now.slice(head.length, now.length - tail.length);
	return added.length > 1 ? head + change(added) + tail : now;
}
