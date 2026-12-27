// How well a search fits an item, from 0 for not at all to 1 for the same text. The rules and
// numbers are those of cmdk and Bits UI (both MIT), so results come in the same order.
const NEXT_LETTER = 1; // right after the last match, or at the start
const AFTER_SPACE = 0.9;
const AFTER_SIGN = 0.8;
const ANYWHERE = 0.17;
const SWAPPED = 0.1; // two letters typed the wrong way round
const PER_SKIPPED = 0.999;
const OTHER_CASE = 0.9999;
const NOT_ALL = 0.99; // the text goes on after the last match

const SIGN = /[\\/_+.#"@[({&]/;
const SPACE = /[\s-]/;
const count = (text, pattern) => [...text].filter((letter) => pattern.test(letter)).length;
const plain = (text) => text.toLowerCase().replace(/[\s-]/g, ' ');

/** @param {string} value @param {string} search @param {string[]} [keywords] */
export function computeCommandScore(value, search, keywords = []) {
	const text = keywords.length ? `${value} ${keywords.join(' ')}` : value;
	const inText = plain(text);
	const wanted = plain(search);
	const known = new Map();

	function best(from, letter) {
		if (letter === search.length) return from === text.length ? 1 : NOT_ALL;
		const key = from * (search.length + 1) + letter;
		if (known.has(key)) return known.get(key);
		let high = 0;
		for (let at = inText.indexOf(wanted[letter], from); at >= 0; at = inText.indexOf(wanted[letter], at + 1)) {
			let score = best(at + 1, letter + 1);
			if (score > high) {
				const before = text[at - 1] ?? '';
				if (at === from) score *= NEXT_LETTER;
				else if (SIGN.test(before) || SPACE.test(before)) {
					const pattern = SIGN.test(before) ? SIGN : SPACE;
					score *= pattern === SIGN ? AFTER_SIGN : AFTER_SPACE;
					if (from > 0) score *= PER_SKIPPED ** count(text.slice(from, at - 1), pattern);
				} else {
					score *= ANYWHERE;
					if (from > 0) score *= PER_SKIPPED ** (at - from);
				}
				if (text[at] !== search[letter]) score *= OTHER_CASE;
			}
			const [here, next, before] = [wanted[letter], wanted[letter + 1] ?? '', inText[at - 1] ?? ''];
			if ((score < SWAPPED && before === next) || (next === here && before !== here)) {
				score = Math.max(score, best(at + 1, letter + 2) * SWAPPED);
			}
			if (score > high) high = score;
		}
		known.set(key, high);
		return high;
	}
	return best(0, 0);
}
