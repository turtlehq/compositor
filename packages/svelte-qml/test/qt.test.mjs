import test from 'node:test';
import assert from 'node:assert/strict';
import { queueMicrotask, setHolder } from '../src/qt.js';

test('queueMicrotask: an error is logged, and the next task still runs', async (t) => {
	const log = t.mock.method(console, 'error', () => {});
	const holder = { _sqErrors: 0, _sqErrorMessages: [] };
	setHolder(holder);
	t.after(() => setHolder(null));
	const ran = [];
	queueMicrotask(() => {
		throw new ReferenceError('Intl is not defined');
	});
	queueMicrotask(() => ran.push('next'));
	await new Promise((resolve) => setImmediate(resolve));
	assert.deepEqual(ran, ['next']);
	assert.equal(log.mock.callCount(), 1);
	assert.match(log.mock.calls[0].arguments[0], /^svelte-qml: ReferenceError: Intl is not defined\n/);
	assert.equal(holder._sqErrors, 1);
	assert.equal(holder._sqErrorMessages.length, 1);
});

test('queueMicrotask: runaway self-queuing loop trips circuit breaker instead of hanging', async (t) => {
	const log = t.mock.method(console, 'error', () => {});
	const holder = { _sqErrors: 0, _sqErrorMessages: [] };
	setHolder(holder);
	t.after(() => setHolder(null));
	let count = 0;
	const spin = () => {
		count += 1;
		queueMicrotask(spin);
	};
	queueMicrotask(spin);
	await new Promise((resolve) => setImmediate(resolve));
	assert.equal(count, 500);
	assert.equal(log.mock.callCount(), 1);
	assert.match(log.mock.calls[0].arguments[0], /microtask drain limit exceeded/);
	assert.equal(holder._sqErrors, 1);
});
