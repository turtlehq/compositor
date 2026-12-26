import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bindRefAttach, composeAttach, clearRef } from '../src/bits/bind-ref.js';
import { buildDialogTriggerSpread, mockDialogCtx } from '../src/bits/spread-contract.js';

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

function readSvelte(rel) {
	return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
}

test('dialog parts: export bindable ref', () => {
	for (const file of [
		'../src/bits/dialog/Trigger.svelte',
		'../src/bits/dialog/Close.svelte',
		'../src/bits/dialog/Content.svelte',
	]) {
		const src = readSvelte(file);
		assert.match(src, /ref\s*=\s*\$bindable\(null\)/, `${file} missing bindable ref`);
		assert.match(src, /bindRefAttach/, `${file} missing bindRefAttach`);
	}
});

test('dialog Trigger: snippet exposes attachTrigger and attachRef', () => {
	const src = readSvelte('../src/bits/dialog/Trigger.svelte');
	assert.match(src, /attachTrigger/);
	assert.match(src, /attachRef/);
});

test('ref-custom-id: dialog trigger spread forwards id', () => {
	const spread = buildDialogTriggerSpread(mockDialogCtx({ open: true, dataState: 'open' }), {
		id: 'my-trigger',
	});
	assert.equal(spread.id, 'my-trigger');
});