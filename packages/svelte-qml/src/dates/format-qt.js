// Qt's side of dateFormat(); the browser's is format-web.js.
import { fullDate, longDate, longTime, monthAndYear, numberParts, toDigits, usesHour12 } from './pattern.js';

// Locale.LongFormat and so on: the enum is not there in a plain script.
const LENGTHS = { long: 0, short: 1, narrow: 2 };
const LONG = 0, SHORT = 1;
const made = new Map();

/** @param {string} [name] such as "de-DE"; the system's language without one */
export function dateFormat(name) {
	const key = name ?? '';
	if (!made.has(key)) made.set(key, build(name));
	return made.get(key);
}

function build(name) {
	let locale = name ? Qt.locale(name) : Qt.locale();
	// What Qt answers for a language it doesn't know.
	if (locale.name === 'C') locale = Qt.locale('en-US');
	const words = {
		shortDate: locale.dateFormat(SHORT),
		longDate: locale.dateFormat(LONG),
		shortTime: locale.timeFormat(SHORT),
		shortDateTime: locale.dateTimeFormat(SHORT),
		month: (month, length, alone) => (alone ? locale.standaloneMonthName(month - 1, LENGTHS[length]) : locale.monthName(month - 1, LENGTHS[length])),
		weekday: (day) => locale.dayName(day, LONG),
		am: locale.amText,
		pm: locale.pmText,
		zero: locale.zeroDigit
	};
	return {
		locale: locale.name.replace(/_/g, '-'),
		rtl: locale.textDirection === 1,
		firstDay: locale.firstDayOfWeek % 7,
		hour12: usesHour12(words),
		parts: (moment, options) => numberParts(moment, options, words),
		number: (value) => toDigits(String(value), words.zero),
		month: (month, length = 'long') => words.month(month, length, true),
		weekday: (day, length = 'narrow') => locale.standaloneDayName(day, LENGTHS[length]),
		monthAndYear: (moment, options = {}) => monthAndYear(moment, options, words),
		long: (moment, withTime) => longDate(moment, words, withTime),
		full: (moment) => fullDate(moment, words),
		time: (moment) => longTime(moment, words)
	};
}
