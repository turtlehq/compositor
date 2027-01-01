// The arithmetic behind the calendars and date fields. Nothing here needs Intl, which Qt's
// JavaScript doesn't have; how dates are written is dateFormat() in the platform.
import {
	CalendarDate, CalendarDateTime, endOfMonth, isSameDay, isSameMonth, startOfMonth, Time, toCalendarDate, ZonedDateTime
} from '@internationalized/date';

/** @typedef {import('@internationalized/date').DateValue} DateValue */

export const isBefore = (date, other) => date.compare(other) < 0;
export const isAfter = (date, other) => date.compare(other) > 0;
export const isBetween = (date, start, end) => !isBefore(date, start) && !isAfter(date, end);
export const hasTime = (date) => date instanceof CalendarDateTime || date instanceof ZonedDateTime;
export const daysInMonth = (date) => date.set({ day: 100 }).day;
/** How many days a range has, with both ends. */
export const daysIn = (start, end) => toCalendarDate(end).compare(toCalendarDate(start)) + 1;
/** 0 is Sunday. */
export const dayOfWeek = (date) => new Date(Date.UTC(2000, 0, 1) + toCalendarDate(date).compare(new CalendarDate(2000, 1, 1)) * 86_400_000).getUTCDay();

export function dateKind(date) {
	if (date instanceof ZonedDateTime) return 'zoneddatetime';
	return date instanceof CalendarDateTime ? 'datetime' : 'date';
}

export function todaysDate() {
	const now = new Date();
	return new CalendarDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** The day a calendar or field starts from: the value's, or today, or the nearest that is allowed. */
export function startingDate({ value, minValue, maxValue, granularity = 'day' }) {
	const chosen = Array.isArray(value) ? value[value.length - 1] : value;
	if (chosen) return chosen;
	let date = todaysDate();
	if (minValue && isBefore(date, toCalendarDate(minValue))) date = toCalendarDate(minValue);
	else if (maxValue && isAfter(date, toCalendarDate(maxValue))) date = toCalendarDate(maxValue);
	if (granularity === 'day') return date;
	return new CalendarDateTime(date.year, date.month, date.day, 0, 0, 0);
}

/** The time of another date, which picking a day keeps. */
export function withTimeOf(date, other) {
	if (!date || !other || !hasTime(date) || !hasTime(other)) return date;
	return date.set({ hour: other.hour, minute: other.minute, second: other.second, millisecond: other.millisecond });
}

function createMonth(date, firstDay, fixedWeeks) {
	const first = startOfMonth(date);
	let from = first.subtract({ days: (dayOfWeek(first) - firstDay + 7) % 7 });
	const last = endOfMonth(date);
	const weeks = [];
	while (!isAfter(from, last) || (fixedWeeks && weeks.length < 6)) {
		const start = from;
		weeks.push(Array.from({ length: 7 }, (_, i) => start.add({ days: i })));
		from = from.add({ days: 7 });
	}
	return { value: date, dates: [].concat(...weeks), weeks };
}

/** @returns {{ value: DateValue, dates: DateValue[], weeks: DateValue[][] }[]} */
export function createMonths({ date, count = 1, firstDay = 0, fixedWeeks = false }) {
	return Array.from({ length: Math.max(1, count) }, (_, i) => createMonth(i ? date.add({ months: i }) : date, firstDay, fixedWeeks));
}

/** The years to choose from: a hundred back and ten ahead, or from the first allowed to the last. */
export function yearsAround(year, minValue, maxValue) {
	const latest = Math.max(year, new Date().getFullYear());
	const to = maxValue ? maxValue.year : latest + 10;
	const from = Math.min(to, minValue ? minValue.year : year < latest - 100 ? year - 10 : latest - 100);
	return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

export { CalendarDate, CalendarDateTime, isSameDay, isSameMonth, Time, toCalendarDate, ZonedDateTime };
