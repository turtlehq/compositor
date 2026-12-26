import { CalendarDate, startOfWeek } from '@internationalized/date';

/** @typedef {{ year: number, month: number, day: number }} PlainDate */
/** @typedef {PlainDate & { outsideMonth: boolean }} GridCell */

// Qt's JavaScript engine has no Intl, which today(), toDate() and
// getLocalTimeZone() need, so month names are spelled out here in English.
const MONTHS = [
	'January', 'February', 'March', 'April', 'May', 'June',
	'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEK_START_ID = /** @type {const} */ (['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']);

/**
 * @param {PlainDate | null | undefined} plain
 * @returns {CalendarDate | null}
 */
export function toCalendarDate(plain) {
	if (!plain) return null;
	return new CalendarDate(plain.year, plain.month, plain.day);
}

/**
 * @param {CalendarDate} date
 * @returns {PlainDate}
 */
export function toPlain(date) {
	return { year: date.year, month: date.month, day: date.day };
}

/**
 * @param {PlainDate | null | undefined} a
 * @param {PlainDate | null | undefined} b
 */
export function samePlain(a, b) {
	if (!a || !b) return false;
	return a.year === b.year && a.month === b.month && a.day === b.day;
}

/**
 * @param {number} [weekStartsOn=0] Sunday = 0
 * @returns {string[]}
 */
export function weekdayLabels(weekStartsOn = 0) {
	const labels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
	return [...labels.slice(weekStartsOn), ...labels.slice(0, weekStartsOn)];
}

/**
 * @param {{ year: number, month: number }} anchorMonth visible month (day ignored)
 * @param {number} [weekStartsOn=0]
 * @returns {GridCell[]}
 */
export function buildMonthGrid(anchorMonth, weekStartsOn = 0) {
	const locale = 'en-US';
	const weekStart = WEEK_START_ID[weekStartsOn] ?? 'sun';
	const monthStart = new CalendarDate(anchorMonth.year, anchorMonth.month, 1);
	let cursor = startOfWeek(monthStart, locale, weekStart);
	/** @type {GridCell[]} */
	const cells = [];
	for (let i = 0; i < 42; i++) {
		const d = cursor.add({ days: i });
		cells.push({
			year: d.year,
			month: d.month,
			day: d.day,
			outsideMonth: d.month !== anchorMonth.month,
		});
	}
	return cells;
}

/** @returns {PlainDate} */
export function defaultPlaceholderMonth() {
	const now = new Date();
	return { year: now.getFullYear(), month: now.getMonth() + 1, day: 1 };
}

/**
 * @param {{ year: number, month: number, day?: number }} anchor
 * @param {number} delta
 * @returns {PlainDate}
 */
export function addMonths(anchor, delta) {
	const d = new CalendarDate(anchor.year, anchor.month, 1).add({ months: delta });
	return { year: d.year, month: d.month, day: 1 };
}

/** @param {{ year: number, month: number, day: number }} cell */
export function cellPlain(cell) {
	return { year: cell.year, month: cell.month, day: cell.day };
}

/**
 * @param {PlainDate | null | undefined} date
 * @returns {string}
 */
export function formatPlain(date) {
	if (!date) return '';
	return `${MONTHS[date.month - 1].slice(0, 3)} ${date.day}, ${date.year}`;
}

/**
 * @param {{ year: number, month: number }} anchorMonth
 * @returns {string}
 */
export function formatMonthYear(anchorMonth) {
	return `${MONTHS[anchorMonth.month - 1]} ${anchorMonth.year}`;
}