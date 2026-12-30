import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDate } from '@internationalized/date';
import { emptyText } from '../src/bits/date-field/empty.js';
import { emptyPart, eraseDigit, limits, realHour, shownHour, step, typeDigit } from '../src/bits/date-field/typing.js';

/** Types keys into one part, and shows each step. "<" is Backspace, and "*" that it goes on. */
function type(name, keys, max, part = emptyPart()) {
	return [...keys].map((key) => {
		const result = key === '<' ? eraseDigit(name, part) : typeDigit(name, part, key, max);
		part = result;
		return `${result.text ?? '-'}${result.next ? '*' : ''}${result.back ? '!' : ''}`;
	}).join(' ');
}

test('months, days, hours and minutes', () => {
	assert.equal(type('month', '1', 12), '1');
	assert.equal(type('month', '12', 12), '1 12*');
	assert.equal(type('month', '13', 12), '1 03*');
	assert.equal(type('month', '5', 12), '05*');
	assert.equal(type('month', '007', 12), '0 0 07*');
	assert.equal(type('day', '31', 31), '3 31*');
	assert.equal(type('day', '31', 30), '3 01*');
	assert.equal(type('hour', '00', 23), '0 00*');
	assert.equal(type('hour', '00', 12), '0 0');
	assert.equal(type('minute', '6', 59), '06*');
	assert.equal(type('minute', '00', 59), '0 00*');
});

test('years', () => {
	assert.equal(type('year', '2026', 9999), '2 0020 0202 2026*');
	assert.equal(type('year', '0025', 9999), '0 0000 0002 0025*');
	assert.equal(type('year', '2026<<15', 9999), '2 0020 0202 2026* 202 20 201 2015*');
});

test('Backspace', () => {
	assert.equal(type('day', '12<<<', 31), '1 12* 1 - -!');
	assert.equal(type('day', '5<', 31), '05* -');
});

test('a part that was left starts anew', () => {
	assert.equal(type('month', '1', 12, { ...emptyPart(), text: '11' }), '1');
});

test('how many days fit', () => {
	const placeholder = parseDate('2026-11-30');
	assert.deepEqual(limits('day', { placeholder }), [1, 31]);
	assert.deepEqual(limits('day', { placeholder, month: 2 }), [1, 28]);
	assert.deepEqual(limits('day', { placeholder, month: 2, year: 2028 }), [1, 29]);
	assert.deepEqual(limits('day', { placeholder, month: 0 }), [1, 31]);
	assert.equal(step('month', 12, 1, [1, 12]), 1);
	assert.equal(step('minute', 0, -1, [0, 59]), 59);
});

test('twelve hours', () => {
	assert.deepEqual([0, 1, 12, 13, 23].map((hour) => shownHour(hour, true)), [12, 1, 12, 1, 11]);
	assert.deepEqual([realHour(12, 'AM', true), realHour(12, 'PM', true), realHour(3, 'PM', true), realHour(15, 'AM', false)], [0, 12, 15, 15]);
});

test('empty parts', () => {
	assert.equal(emptyText('day', 'de-DE'), 'tt');
	assert.equal(emptyText('year', 'zh-Hant-TW'), '年');
	assert.equal(emptyText('month', 'xx'), 'mm');
	assert.equal(emptyText('hour', 'en'), '––');
});
