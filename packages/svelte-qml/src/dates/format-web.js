// The browser's side of dateFormat(); Qt's is format-qt.js.
import { CalendarDate, startOfWeek } from '@internationalized/date';

const made = new Map();

/** @param {string} [name] such as "de-DE"; the browser's language without one */
export function dateFormat(name) {
	const key = name ?? '';
	if (!made.has(key)) made.set(key, build(name ?? globalThis.navigator?.language ?? 'en-US'));
	return made.get(key);
}

// Every date is shown as it is, so the time zone is the same going in and coming out.
function at({ year, month, day, hour = 0, minute = 0, second = 0 }) {
	const date = new Date(Date.UTC(2000, month - 1, day, hour, minute, second));
	date.setUTCFullYear(year, month - 1, day);
	return date;
}

function build(locale) {
	const formats = new Map();
	const format = (options) => {
		const key = JSON.stringify(options);
		if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(locale, { ...options, calendar: 'gregory', timeZone: 'UTC' }));
		return formats.get(key);
	};
	const parts = (moment, { hour12, ...options }) => {
		// "24:00" is what some browsers write for midnight with hour12: false.
		const cycle = hour12 === undefined ? {} : hour12 ? { hour12: true } : { hourCycle: 'h23' };
		return format({ ...options, ...cycle }).formatToParts(at(moment)).map(({ type, value }) => ({ type, value }));
	};
	const sunday = new CalendarDate(2023, 1, 1);
	const numbers = new Intl.NumberFormat(locale, { useGrouping: false });
	return {
		locale,
		rtl: /^(ar|fa|he|ur|ps|ckb|yi|dv|ug)\b/.test(locale),
		firstDay: (7 - sunday.compare(startOfWeek(sunday, locale))) % 7,
		hour12: Boolean(format({ hour: 'numeric' }).resolvedOptions().hour12),
		parts,
		number: (value) => numbers.format(value),
		month: (month, length = 'long') => format({ month: length }).format(at({ year: 2023, month, day: 1 })),
		weekday: (day, length = 'narrow') => format({ weekday: length }).format(at({ year: 2023, month: 1, day: 1 + day })),
		monthAndYear: (moment, options = {}) => format({ month: options.month ?? 'long', year: options.year ?? 'numeric' }).format(at({ ...moment, day: 1 })),
		long: (moment, withTime) => format({ dateStyle: 'long', ...(withTime ? { timeStyle: 'medium' } : {}) }).format(at(moment)),
		full: (moment) => format({ dateStyle: 'full' }).format(at(moment)),
		time: (moment) => format({ timeStyle: 'medium' }).format(at(moment))
	};
}
