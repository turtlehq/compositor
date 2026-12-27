// How a date or time is typed, one part at a time. A part is `{ text, fresh, zero, edited, keys }`:
// what is typed so far, or null, and whether the next digit starts it anew. Hours are as they
// are shown: 1 to 12 where there is AM and PM.
import { daysInMonth } from '../calendar/dates.js';

export const DATE_PARTS = ['year', 'month', 'day'];
export const TIME_PARTS = ['hour', 'minute', 'second'];

export const emptyPart = () => ({ text: null, fresh: true, zero: false, edited: false, keys: 0 });
/** How a part is written when it is done. */
export const written = (part, number) => String(number).padStart(part === 'year' ? 4 : 2, '0');
export const numberOf = (text) => (text === null ? null : Number.parseInt(text, 10));

/** The lowest and highest that fit. A day may be up to 31 until its month is known. */
export function limits(part, { month = null, year = null, placeholder, hour12 }) {
	if (part === 'year') return [1, 9999];
	if (part === 'month') return [1, 12];
	if (part === 'day') return [1, month ? daysInMonth(placeholder.set({ day: 1 }).set({ year: year || placeholder.year }).set({ month })) : 31];
	if (part === 'hour') return hour12 ? [1, 12] : [0, 23];
	return [0, 59];
}

/** @returns {{ next: boolean }} with the part after it, and whether to go on to the next one */
export function typeDigit(name, part, digit, max) {
	const num = Number(digit);
	const before = part.fresh ? null : part.text;
	const zero = !part.fresh && part.zero;
	const done = (text, next, more = {}) => ({ ...emptyPart(), fresh: false, text, next, ...more });

	if (name === 'year') {
		const keys = (part.fresh ? 0 : part.keys) + 1;
		const edited = !part.fresh && part.edited;
		if (before === null) return done(digit, false, { keys, edited });
		const typed = String(Number(before + digit));
		if (typed.length >= 4) return done(typed.slice(0, 4), true, { keys });
		// After Backspace it is written as it is typed, and otherwise "0002", "0020", "0202".
		const text = edited ? before + digit : typed.padStart(4, '0');
		return done(text, edited ? text.length >= 4 : keys >= 4, { keys, edited });
	}
	if (before === null) {
		if (num === 0) return done('0', false, { zero: true });
		return num > Math.floor(max / 10) ? done(`0${num}`, true) : done(digit, false);
	}
	if (zero) {
		if (num !== 0) return done(`0${num}`, true);
		// Midnight, and on the hour. There is no month, day or twelve-hour hour 0.
		if (name === 'minute' || name === 'second' || (name === 'hour' && max === 23)) return done('00', true);
		return done('0', false, { zero: true });
	}
	const both = Number(before + digit);
	return both > max ? done(`0${num}`, true) : done(String(both), true);
}

/** Takes the last digit away. Gives `back: true` where there was nothing to take. */
export function eraseDigit(name, part) {
	const { text } = part;
	if (text === null) return { ...emptyPart(), back: true };
	const gone = text.length === 1 || (name !== 'year' && text[0] === '0');
	return { ...emptyPart(), fresh: false, edited: true, text: gone ? null : text.slice(0, -1) };
}

/** Up and Down: past the last comes the first. */
export function step(name, number, by, [min, max]) {
	const next = number + by;
	if (next > max) return min;
	return next < min ? max : next;
}

/** "13" is 1 PM. */
export const shownHour = (hour, hour12) => (hour12 ? hour % 12 || 12 : hour);
export const realHour = (shown, period, hour12) => (hour12 ? (shown % 12) + (period === 'PM' ? 12 : 0) : shown);
