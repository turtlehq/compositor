import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDate, parseDateTime } from '@internationalized/date';
import { createMonths, dayOfWeek, daysIn, daysInMonth, startingDate, withTimeOf, yearsAround } from '../src/bits/calendar/dates.js';
import { dateFormat } from '../src/dates/format-web.js';

const day = (text) => parseDate(text);

test('weeks begin on the day asked for and cover the whole month', () => {
	for (const firstDay of [0, 1, 6]) {
		for (let month = 1; month <= 12; month++) {
			const date = day(`2026-${String(month).padStart(2, '0')}-10`);
			const [{ weeks, dates }] = createMonths({ date, firstDay });
			assert.ok(weeks.every((week) => week.length === 7 && dayOfWeek(week[0]) === firstDay));
			assert.equal(dates.filter((one) => one.month === month).length, daysInMonth(date));
			assert.ok(weeks[0].some((one) => one.month === month) && weeks[weeks.length - 1].some((one) => one.month === month));
		}
	}
});

test('six weeks where they are fixed, and one month after another', () => {
	const february = { date: day('2026-02-01'), firstDay: 0 };
	assert.equal(createMonths(february)[0].weeks.length, 4);
	assert.equal(createMonths({ ...february, fixedWeeks: true })[0].weeks.length, 6);
	assert.deepEqual(createMonths({ date: day('2026-12-31'), count: 3 }).map((month) => month.value.toString()), ['2026-12-31', '2027-01-31', '2027-02-28']);
});

test('weekdays, lengths and leap years', () => {
	assert.equal(dayOfWeek(day('2026-12-27')), 0);
	assert.equal(dayOfWeek(day('1969-07-20')), 0);
	assert.equal(daysInMonth(day('2028-02-01')), 29);
	assert.equal(daysIn(day('2026-03-28'), day('2026-03-30')), 3);
});

test('where a calendar starts', () => {
	assert.equal(startingDate({ value: [day('2026-01-02'), day('2026-05-06')] }).toString(), '2026-05-06');
	assert.equal(startingDate({ minValue: day('2999-05-06') }).toString(), '2999-05-06');
	assert.equal(startingDate({ maxValue: day('1999-05-06') }).toString(), '1999-05-06');
});

test('a new day keeps the time', () => {
	assert.equal(withTimeOf(parseDateTime('2026-05-06T00:00'), parseDateTime('2026-01-02T14:30')).toString(), '2026-05-06T14:30:00');
	assert.equal(withTimeOf(day('2026-05-06'), undefined).toString(), '2026-05-06');
});

test('years to choose from', () => {
	const now = new Date().getFullYear();
	const years = yearsAround(now);
	assert.deepEqual([years[0], years[years.length - 1]], [now - 100, now + 10]);
	assert.deepEqual(yearsAround(2026, day('2024-01-01'), day('2027-01-01')), [2024, 2025, 2026, 2027]);
});

test('dates in words', () => {
	const moment = { year: 2026, month: 3, day: 9, hour: 15, minute: 4, second: 5 };
	assert.equal(dateFormat('en-US').full(moment), 'Monday, March 9, 2026');
	assert.equal(dateFormat('de-DE').full(moment), 'Montag, 9. März 2026');
	assert.equal(dateFormat('en-US').firstDay, 0);
	assert.equal(dateFormat('de-DE').firstDay, 1);
});
