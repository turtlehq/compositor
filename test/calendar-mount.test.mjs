import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildMonthGrid, samePlain } from '../src/bits/calendar/date-math.js';

test('date-math: buildMonthGrid returns 42 cells for a month', () => {
	const cells = buildMonthGrid({ year: 2026, month: 12 }, 0);
	assert.equal(cells.length, 42);
	const inMonth = cells.filter((c) => !c.outsideMonth);
	assert.ok(inMonth.length >= 28 && inMonth.length <= 31);
	assert.equal(cells[0].year, cells[0].year);
	assert.ok(cells.some((c) => c.outsideMonth));
});

test('date-math: samePlain compares calendar days', () => {
	assert.ok(samePlain({ year: 2026, month: 1, day: 2 }, { year: 2026, month: 1, day: 2 }));
	assert.ok(!samePlain({ year: 2026, month: 1, day: 2 }, { year: 2026, month: 1, day: 3 }));
});

function readSvelte(rel) {
	return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
}

test('calendar parts: Root, Grid, Cell sources exist with grid roles', () => {
	const root = readSvelte('../src/bits/calendar/Root.svelte');
	const grid = readSvelte('../src/bits/calendar/Grid.svelte');
	const cell = readSvelte('../src/bits/calendar/Cell.svelte');
	assert.match(root, /setCalendarContext/);
	assert.match(root, /\$bindable/);
	assert.match(grid, /buildMonthGrid/);
	assert.match(grid, /role="grid"/);
	assert.match(cell, /role="gridcell"/);
	assert.match(cell, /isCellFocused/);
	assert.match(cell, /tabindex=\{unavailable \? -1 : ctx\.isCellFocused\(day\) \? 0 : -1\}/);
	assert.match(cell, /data-selected/);
	assert.match(cell, /data-outside-month/);
});

test('package.json lists @internationalized/date', () => {
	const pkg = JSON.parse(
		readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'),
	);
	assert.ok(pkg.dependencies?.['@internationalized/date']);
});