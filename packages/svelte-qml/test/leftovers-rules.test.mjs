import test from 'node:test';
import assert from 'node:assert/strict';
import { changePasted, settleCaret } from '../src/bits/pin-input/caret.js';
import { placeThumb, scrollFor } from '../src/bits/scroll-area/thumb.js';

const at = (start, end = start) => ({ start, end });

test('PIN input: the caret marks the digit it is on, and adds after the last one', () => {
	assert.deepEqual(settleCaret(at(0), null, 0, 4), at(0));
	assert.deepEqual(settleCaret(at(2), at(1), 2, 4), at(2));
	assert.deepEqual(settleCaret(at(4), at(3), 4, 4), at(3, 4));
	assert.deepEqual(settleCaret(at(0), at(1, 2), 4, 4), at(0, 1));
	assert.deepEqual(settleCaret(at(2), at(2, 3), 4, 4), at(1, 2), 'left');
	assert.deepEqual(settleCaret(at(2), at(1, 2), 4, 4), at(2, 3), 'right');
	assert.deepEqual(settleCaret(at(1), at(2), 2, 4), at(1, 2), 'left, from where one is added');
	assert.deepEqual(settleCaret(at(0, 4), at(2), 4, 4), at(0, 4), 'all of it');
	assert.deepEqual(settleCaret(at(1), at(0), 1, 1), at(0, 1));
});

test('PIN input: only what was pasted is changed', () => {
	const bare = (text) => text.replaceAll('-', '');
	assert.equal(changePasted('', '123-456', at(0), bare), '123456');
	assert.equal(changePasted('1-', '1-2-3', at(2), bare), '1-23');
	assert.equal(changePasted('1234', '1-94', at(1, 3), bare), '194');
	assert.equal(changePasted('12', '12-', at(2), bare), '12-', 'one letter is typed, not pasted');
	assert.equal(changePasted('1234', '9-9-9', at(3, 4), bare), '999', 'filled in by something else');
});

test('scroll area: the thumb and what is scrolled follow each other', () => {
	const bar = { view: 100, content: 400, at: 0, length: 104, start: 2, end: 2 };
	assert.deepEqual(placeThumb(bar), { size: 25, offset: 2 });
	assert.deepEqual(placeThumb({ ...bar, at: 300 }), { size: 25, offset: 77 });
	assert.deepEqual(placeThumb({ ...bar, at: 900 }), { size: 25, offset: 77 }, 'pulled past the end');
	assert.equal(placeThumb({ ...bar, content: 90000 }).size, 18);
	assert.equal(placeThumb({ ...bar, content: 80 }).size, 0);
	for (const to of [0, 75, 300]) assert.ok(Math.abs(scrollFor(placeThumb({ ...bar, at: to }).offset, bar) - to) < 1e-9);
	assert.equal(scrollFor(-50, bar), 0);
	assert.equal(scrollFor(500, bar), 300);
});
