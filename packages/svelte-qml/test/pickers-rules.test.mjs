import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCommandScore as score } from '../src/bits/command/score.js';
import { Steps } from '../src/bits/slider/steps.js';

test('slider steps: from min, by step, up to max', () => {
	const steps = new Steps(5, 10, 32);
	assert.deepEqual(steps.all(), [10, 15, 20, 25, 30]);
	for (const [value, near] of [[-4, 10], [12.4, 10], [12.5, 10], [12.6, 15], [99, 30]]) assert.equal(steps.snap(value), near, `${value}`);
});

test('slider steps: no rounding errors', () => {
	assert.deepEqual(new Steps(0.1, 0, 0.5).all(), [0, 0.1, 0.2, 0.3, 0.4, 0.5]);
	assert.equal(new Steps(1e-7, 0, 1).at(3), 3e-7);
	assert.equal(new Steps(0.1, 0, 1).next(0.2, 1), 0.3);
});

test('slider steps: one up or down, and a value between two goes to the nearest', () => {
	const steps = new Steps(10, 0, 50);
	assert.equal(steps.next(20, 1), 30);
	assert.equal(steps.next(0, -1), 0);
	assert.equal(steps.next(50, 1), 50);
	assert.equal(steps.next(17, 1), 20);
});

test('slider steps: a list, in any order and with some out of range', () => {
	const steps = new Steps([50, 10, 10, 200, 20], 0, 100);
	assert.deepEqual(steps.all(), [10, 20, 50]);
	assert.equal(steps.snap(36), 50);
	assert.equal(steps.next(20, 1), 50);
	assert.equal(new Steps([], 0, 100).snap(7), 7);
});

test('slider steps: numbers that cannot work are refused', () => {
	for (const args of [[0, 0, 10], [-1, 0, 10], [1, 0, Infinity], [NaN, 0, 1]]) assert.throws(() => new Steps(...args), /finite min and max/);
});

test('command score: the same numbers and order as Bits UI', () => {
	assert.equal(score('Car', 'Car'), 1);
	assert.equal(score('Car', 'x'), 0);
	const order = (search, ...items) => items.map((item) => [score(item, search), item]).sort((a, b) => b[0] - a[0]).map(([, item]) => item);
	assert.deepEqual(order('car', 'Scarf', 'Calendar', 'Card', 'Car'), ['Car', 'Card', 'Calendar', 'Scarf']);
	assert.deepEqual(order('sp', 'Wasp', 'Open Settings Page', 'Spell'), ['Spell', 'Open Settings Page', 'Wasp']);
	assert.ok(score('Calculator', 'sum', ['sum']) > 0);
	assert.ok(score('html', 'hmtl') > 0, 'two letters the wrong way round');
});
