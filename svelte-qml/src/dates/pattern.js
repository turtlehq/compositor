// Dates from the patterns that Qt's Locale gives, such as "dddd, MMMM d, yyyy". Qt's
// JavaScript has no Intl. The results are what Intl.DateTimeFormat gives in a browser,
// for the Gregorian calendar.

/** @typedef {{ year: number, month: number, day: number, hour?: number, minute?: number, second?: number }} Moment */
/** @typedef {{ type: string, value: string }} DatePart */
/**
 * What a language says about dates.
 * @typedef {object} DateWords
 * @property {string} shortDate @property {string} longDate @property {string} shortTime @property {string} shortDateTime
 * @property {(month: number, length: string, alone: boolean) => string} month 1 to 12
 * @property {string} am @property {string} pm @property {string} zero
 */

const TYPES = { d: 'day', M: 'month', y: 'year', h: 'hour', H: 'hour', m: 'minute', s: 'second' };

/** @returns {{ type: string, text: string }[]} for a literal, text is what it says; for the others, the letters */
export function readPattern(pattern) {
	const found = [];
	const literal = (text) => {
		const last = found[found.length - 1];
		if (last?.type === 'literal') last.text += text;
		else found.push({ type: 'literal', text });
	};
	for (let i = 0; i < pattern.length;) {
		const c = pattern[i];
		if (c === "'") {
			if (pattern[i + 1] === "'") { literal("'"); i += 2; continue; }
			let text = '';
			for (i++; i < pattern.length; i++) {
				if (pattern[i] !== "'") text += pattern[i];
				else if (pattern[i + 1] === "'") { text += "'"; i++; }
				else break;
			}
			literal(text);
			i++;
		} else if (c === 'a' || c === 'A') {
			const two = pattern[i + 1] === 'p' || pattern[i + 1] === 'P';
			found.push({ type: 'dayPeriod', text: 'AP' });
			i += two ? 2 : 1;
		} else if (TYPES[c]) {
			let end = i;
			while (pattern[end] === c) end++;
			const text = pattern.slice(i, end);
			found.push({ type: c === 'd' && text.length > 2 ? 'weekday' : TYPES[c], text });
			i = end;
		} else {
			literal(c);
			i++;
		}
	}
	return found;
}

/** Takes parts away, each with the text after it, or before it where it was the last. */
function without(tokens, types) {
	const kept = [];
	for (let i = 0; i < tokens.length; i++) {
		if (!types.includes(tokens[i].type)) { kept.push(tokens[i]); continue; }
		if (tokens[i + 1]?.type === 'literal') i++;
	}
	return kept;
}

/** Text left at either end once what it stood next to is gone. */
function trimmed(tokens) {
	const last = tokens[tokens.length - 1];
	if (last?.type === 'literal') {
		const text = last.text.replace(/[\s,،]+$/, '');
		if (text) return [...tokens.slice(0, -1), { ...last, text }];
		return tokens.slice(0, -1);
	}
	return tokens;
}

export const usesHour12 = (words) => readPattern(words.shortTime).some((token) => token.type === 'dayPeriod');

export function toDigits(text, zero) {
	if (!zero || zero === '0') return text;
	return text.replace(/[0-9]/g, (digit) => String.fromCodePoint(zero.codePointAt(0) + Number(digit)));
}

function fill(tokens, moment, options, words, hour12) {
	const number = (value, length) => toDigits(length === '2-digit' ? String(value).padStart(2, '0') : String(value), words.zero);
	return tokens.map(({ type, text }) => {
		if (type === 'literal') return { type, value: text };
		if (type === 'dayPeriod') return { type, value: (moment.hour ?? 0) < 12 ? words.am : words.pm };
		if (type === 'month' && text.length > 2) return { type, value: words.month(moment.month, text.length > 3 ? 'long' : 'short', false) };
		if (type === 'hour') {
			const hour = moment.hour ?? 0;
			return { type, value: number(hour12 ? hour % 12 || 12 : hour, options.hour) };
		}
		if (type === 'year' && options.year === '2-digit') return { type, value: number(moment.year % 100, '2-digit') };
		// Intl writes minutes and seconds with two digits next to others, whatever is asked for.
		if (type === 'minute' || type === 'second') return { type, value: number(moment[type] ?? 0, '2-digit') };
		return { type, value: number(moment[type], options[type]) };
	});
}

/**
 * The parts of a date in numbers, in the order the language has them.
 * @param {Moment} moment
 * @param {{ year?: string, month?: string, day?: string, hour?: string, minute?: string, second?: string, hour12?: boolean }} options
 *   'numeric' or '2-digit' for each part that is wanted
 * @param {DateWords} words
 * @returns {DatePart[]}
 */
export function numberParts(moment, options, words) {
	const date = options.year || options.month || options.day;
	const hour12 = options.hour12 ?? usesHour12(words);
	let tokens = readPattern(!options.hour ? words.shortDate : date ? words.shortDateTime : words.shortTime);

	if (options.hour) {
		const has = tokens.some((token) => token.type === 'dayPeriod');
		if (!hour12 && has) {
			const i = tokens.findIndex((token) => token.type === 'dayPeriod');
			// It is before the hour in some languages, and its space goes with it.
			const before = tokens[i - 1]?.type === 'literal' && !tokens[i - 1].text.trim();
			tokens.splice(before ? i - 1 : i, before || tokens[i + 1]?.type === 'literal' ? 2 : 1);
		}
		if (hour12 && !has) {
			const last = tokens.map((token) => token.type).lastIndexOf('minute');
			tokens.splice(last + 1, 0, { type: 'literal', text: ' ' }, { type: 'dayPeriod', text: 'AP' });
		}
		const minute = tokens.findIndex((token) => token.type === 'minute');
		const between = tokens[minute - 1]?.type === 'literal' ? tokens[minute - 1] : { type: 'literal', text: ':' };
		if (!options.minute) tokens.splice(minute - 1, 2);
		else if (options.second) tokens.splice(minute + 1, 0, { ...between }, { type: 'second', text: 'ss' });
	}
	const gone = ['year', 'month', 'day'].filter((type) => date && !options[type]);
	if (gone.length) tokens = trimmed(without(tokens, gone));
	return fill(tokens, moment, options, words, hour12);
}

const join = (parts) => parts.map((part) => part.value).join('');

/** "March 9, 2026", and what time where it is asked for. */
export function longDate(moment, words, withTime = false) {
	const date = join(fill(trimmed(without(readPattern(words.longDate), ['weekday'])), moment, {}, words, false));
	return withTime ? `${date} ${longTime(moment, words)}` : date;
}

/** "Monday, March 9, 2026" */
export function fullDate(moment, words) {
	return join(readPattern(words.longDate).map((token) => {
		if (token.type === 'weekday') return { value: words.weekday(new Date(moment.year, moment.month - 1, moment.day).getDay()) };
		return fill([token], moment, {}, words, false)[0];
	}));
}

/** "3:04:05 PM" */
export function longTime(moment, words) {
	return join(numberParts(moment, { hour: 'numeric', minute: '2-digit', second: '2-digit' }, words));
}

/** "March 2026", in the order the language has them. */
export function monthAndYear(moment, options, words) {
	const month = options.month ?? 'long', year = options.year ?? 'numeric';
	if (month === 'numeric' || month === '2-digit') return join(numberParts(moment, { month, year }, words));
	const tokens = trimmed(without(readPattern(words.longDate), ['weekday', 'day']));
	return join(tokens.map((token) => {
		// "2026年3月": the month is a number there, and its word is in the text after it.
		if (token.type === 'month' && token.text.length > 2) return { value: words.month(moment.month, month, true) };
		return fill([token], moment, { year }, words, false)[0];
	}));
}
