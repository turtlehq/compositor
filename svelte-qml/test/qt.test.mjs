import test from 'node:test';
import assert from 'node:assert/strict';
import { queueMicrotask } from '../src/qt.js';

test('queueMicrotask: an error is logged, and the next task still runs', async (t) => {
	const log = t.mock.method(console, 'error', () => {});
	const ran = [];
	queueMicrotask(() => {
		throw new ReferenceError('Intl is not defined');
	});
	queueMicrotask(() => ran.push('next'));
	await new Promise((resolve) => setImmediate(resolve));
	assert.deepEqual(ran, ['next']);
	assert.equal(log.mock.callCount(), 1);
	assert.match(log.mock.calls[0].arguments[0], /^svelte-qml: ReferenceError: Intl is not defined\n/);
});
