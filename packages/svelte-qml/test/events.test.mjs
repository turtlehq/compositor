import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeQtKey } from '../src/events.js';

const ALT = 0x08000000;
const CTRL = 0x04000000;
const META = 0x10000000;

test('normalizeQtKey names modified letter keys even when macOS changes the text', () => {
	assert.equal(normalizeQtKey(88, '≈', ALT), 'x');
	assert.equal(normalizeQtKey(70, 'ƒ', ALT), 'f');
	assert.equal(normalizeQtKey(80, 'π', ALT), 'p');
	assert.equal(normalizeQtKey(88, '', META), 'x');
	assert.equal(normalizeQtKey(88, 'X', META), 'X');
});

test('normalizeQtKey keeps typed text and shifted letters without a chord', () => {
	assert.equal(normalizeQtKey(88, 'x', 0), 'x');
	assert.equal(normalizeQtKey(88, 'X', 0x02000000), 'X');
	assert.equal(normalizeQtKey(88, 'x', 0x02000000), 'x');
});

test('normalizeQtKey keeps named punctuation and arrow keys', () => {
	assert.equal(normalizeQtKey(44, '≤', ALT), ',');
	assert.equal(normalizeQtKey(47, '÷', META), '/');
	assert.equal(normalizeQtKey(91, '', META), '[');
	assert.equal(normalizeQtKey(16777234, '', META), 'ArrowLeft');
});
