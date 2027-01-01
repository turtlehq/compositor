import test from 'node:test';
import assert from 'node:assert/strict';
import { getPageItems, pageCount, pageRange } from '../src/bits/pagination/pages.js';
import { matchesPattern, REGEXP_ONLY_DIGITS } from '../src/bits/pin-input/patterns.js';

const labels = (items) => items.map((item) => (item.type === 'page' ? item.value : '…'));

test('pagination page list keeps first, last, and siblings', () => {
	assert.equal(pageCount(100, 10), 10);
	assert.deepEqual(pageRange(100, 10, 2), { start: 11, end: 20 });
	assert.deepEqual(labels(getPageItems({ page: 1, totalPages: 10, siblingCount: 1 })), [1, 2, 3, 4, '…', 10]);
	assert.deepEqual(labels(getPageItems({ page: 5, totalPages: 10, siblingCount: 1 })), [1, '…', 4, 5, 6, '…', 10]);
	assert.deepEqual(labels(getPageItems({ page: 10, totalPages: 10, siblingCount: 1 })), [1, '…', 7, 8, 9, 10]);
	assert.deepEqual(labels(getPageItems({ page: 1, totalPages: 3, siblingCount: 1 })), [1, 2, 3]);
});

test('pin input patterns allow empty and reject the wrong letters', () => {
	assert.equal(matchesPattern(REGEXP_ONLY_DIGITS, ''), true);
	assert.equal(matchesPattern(REGEXP_ONLY_DIGITS, '12'), true);
	assert.equal(matchesPattern(REGEXP_ONLY_DIGITS, '1a'), false);
});
