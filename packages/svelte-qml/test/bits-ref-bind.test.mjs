import test from 'node:test';
import assert from 'node:assert/strict';
import { bindRefAttach, composeAttach, clearRef } from '../src/bits/bind-ref.js';

test('bindRefAttach: sets ref on attach and clears on detach', () => {
	let current = null;
	const attach = bindRefAttach(
		() => current,
		(v) => {
			current = v;
		},
	);
	const node = { type: 'element', item: {} };
	const off = attach(node);
	assert.equal(current, node);
	off();
	assert.equal(current, null);
});

test('bindRefAttach: clearRef only clears matching node', () => {
	let current = { id: 'a' };
	const other = { id: 'b' };
	clearRef(
		() => current,
		(v) => {
			current = v;
		},
		other,
	);
	assert.equal(current.id, 'a');
	clearRef(
		() => current,
		(v) => {
			current = v;
		},
		current,
	);
	assert.equal(current, null);
});

test('composeAttach: runs multiple attach cleanups', () => {
	const order = [];
	const a = (node) => {
		order.push('a-in');
		return () => order.push('a-out');
	};
	const b = (node) => {
		order.push('b-in');
		return () => order.push('b-out');
	};
	const attach = composeAttach(a, b);
	const off = attach({ type: 'element' });
	assert.deepEqual(order, ['a-in', 'b-in']);
	off();
	assert.deepEqual(order, ['a-in', 'b-in', 'a-out', 'b-out']);
});
