import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { addMonths } from '../src/bits/calendar/date-math.js';
import { buildMonthGrid } from '../src/bits/calendar/date-math.js';
import { moveFocusInGrid } from '../src/bits/calendar/calendar-move-focus.js';

test('date-math: addMonths shifts visible month', () => {
	const dec = { year: 2026, month: 12, day: 1 };
	const jan = addMonths(dec, 1);
	assert.equal(jan.year, 2027);
	assert.equal(jan.month, 1);
	const back = addMonths(jan, -1);
	assert.equal(back.month, 12);
});

test('calendar-move-focus: arrow moves within 42-cell grid', () => {
	const grid = buildMonthGrid({ year: 2026, month: 12 }, 0);
	const start = { year: grid[10].year, month: grid[10].month, day: grid[10].day };
	const right = moveFocusInGrid(grid, start, 'ArrowRight');
	assert.notDeepEqual(right, start);
	const down = moveFocusInGrid(grid, start, 'ArrowDown');
	assert.equal(down.day, grid[17].day);
});

function readSvelte(rel) {
	return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
}

test('date-picker parts: Root, Trigger, Portal, Content exist', () => {
	const root = readSvelte('../src/bits/date-picker/Root.svelte');
	const trigger = readSvelte('../src/bits/date-picker/Trigger.svelte');
	const portal = readSvelte('../src/bits/date-picker/Portal.svelte');
	const content = readSvelte('../src/bits/date-picker/Content.svelte');
	assert.match(root, /pickDate/);
	assert.match(root, /closeOnSelect/);
	assert.match(trigger, /buildDatePickerTriggerSpread/);
	assert.match(portal, /presence\.mounted/);
	assert.match(content, /Calendar\.Header/);
	assert.match(content, /bindFloatingPosition/);
});

test('calendar header: prev/next and keyboard on Cell', () => {
	const header = readSvelte('../src/bits/calendar/Header.svelte');
	const prev = readSvelte('../src/bits/calendar/PrevButton.svelte');
	const cell = readSvelte('../src/bits/calendar/Cell.svelte');
	assert.match(header, /PrevButton/);
	assert.match(prev, /addMonths/);
	assert.match(cell, /handleCellKeyDown/);
	assert.match(cell, /registerCellFocus/);
});