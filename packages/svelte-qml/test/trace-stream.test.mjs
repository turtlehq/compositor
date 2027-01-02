import test from 'node:test';
import assert from 'node:assert/strict';
import { createTraceServer } from '../examples/trace/server.js';
import { createTraceTransport } from '../examples/trace/transport.js';
import { traceServerUrl } from '../examples/trace/config.js';
import { createTraceStore } from '../src/ui/trace/model.js';

async function until(check, { timeout = 3000, label = 'condition' } = {}) {
	const started = Date.now();
	while (!check()) {
		if (Date.now() - started > timeout) {
			throw new Error(`timed out waiting for ${label}`);
		}
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
}

async function withServer(options, work) {
	const trace = createTraceServer({ delayScale: 0.01, ...options });
	await trace.listen(0, '127.0.0.1');
	try {
		return await work(trace);
	} finally {
		await trace.close();
	}
}

test('trace: replay server streams a passing run after approve', async () => {
	await withServer({}, async (trace) => {
		const events = [];
		const errors = [];
		const store = createTraceStore({ title: 'Live run' });
		const transport = createTraceTransport({
			server: trace.url,
			scenario: 'pass',
			onEvent: (event) => {
				events.push(event);
				store.push(event);
			},
			onError: (error) => errors.push(error)
		});
		try {
			await transport.connect();
			await until(() => events.some((event) => event.type === 'approval-needed'), { label: 'approval-needed' });
			assert.equal(store.node.status, 'waiting');
			assert.equal(store.node.approval.state, 'waiting');
			assert.equal(await transport.approve(), true);
			await until(() => events.some((event) => event.type === 'run-finished'), { label: 'run-finished' });
			await transport.wait();
			assert.deepEqual(errors, []);
			assert.equal(events[0].type, 'approval-needed');
			assert.ok(events.some((event) => event.type === 'worker-output' && event.text.includes('Reading')));
			assert.ok(events.some((event) => event.type === 'verify-result' && event.result.ok));
			const finished = events[events.length - 1];
			assert.equal(finished.type, 'run-finished');
			assert.equal(finished.envelope.reason, 'passed');
			assert.equal(store.node.status, 'success');
			assert.equal(store.eventCount, events.length);
			const worker = store.node.children.find((child) => child.kind === 'worker');
			const verify = store.node.children.find((child) => child.kind === 'verify');
			assert.match(worker.output.stdout, /Reading src\/ui\/trace\/model\.js/);
			assert.equal(verify.status, 'success');
		} finally {
			transport.stop();
		}
	});
});

test('trace: replay server handles decline, cancel, and verify failure', async () => {
	await withServer({}, async (trace) => {
		const declineEvents = [];
		const declined = createTraceTransport({
			server: trace.url,
			scenario: 'pass',
			onEvent: (event) => declineEvents.push(event)
		});
		await declined.connect();
		await until(() => declineEvents.length === 1, { label: 'decline approval-needed' });
		await declined.decline();
		await until(() => declineEvents.some((event) => event.type === 'run-finished'), { label: 'declined result' });
		assert.equal(declineEvents.find((event) => event.type === 'approval-declined').reason, 'declined');
		assert.equal(declineEvents.find((event) => event.type === 'run-finished').envelope.reason, 'approval-declined');
		declined.stop();

		const cancelEvents = [];
		const cancelled = createTraceTransport({
			server: trace.url,
			scenario: 'pass',
			onEvent: (event) => cancelEvents.push(event)
		});
		await cancelled.connect();
		await until(() => cancelEvents.some((event) => event.type === 'approval-needed'), { label: 'cancel approval-needed' });
		await cancelled.approve();
		await until(() => cancelEvents.some((event) => event.type === 'worker-output'), { label: 'worker output before cancel' });
		await cancelled.cancel();
		await until(() => cancelEvents.some((event) => event.type === 'run-finished'), { label: 'cancel result' });
		const cancelledFinish = cancelEvents.find((event) => event.type === 'run-finished');
		assert.equal(cancelledFinish.envelope.reason, 'cancelled');
		assert.ok(cancelEvents.some((event) => event.type === 'run-cancelled' && event.reason === 'cancel'));
		cancelled.stop();

		const failedEvents = [];
		const failed = createTraceTransport({
			server: trace.url,
			scenario: 'verify-fail',
			onEvent: (event) => failedEvents.push(event)
		});
		await failed.connect();
		await until(() => failedEvents.some((event) => event.type === 'approval-needed'), { label: 'failed approval-needed' });
		await failed.approve();
		await until(() => failedEvents.some((event) => event.type === 'run-finished'), { label: 'failed result' });
		const failedFinish = failedEvents.find((event) => event.type === 'run-finished');
		assert.equal(failedFinish.envelope.reason, 'verify-failed');
		assert.ok(failedEvents.some((event) => event.type === 'verify-result' && event.result.ok === false));
		failed.stop();
	});
});

test('trace: replay server rejects invalid actions and reports unknown scenarios', async () => {
	await withServer({}, async (trace) => {
		const missing = await fetch(`${trace.url}/api/trace/runs/nope/approve`, { method: 'POST', body: '{}' });
		assert.equal(missing.status, 404);
		const bad = await fetch(`${trace.url}/api/trace/runs`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ scenario: 'nope' })
		});
		assert.equal(bad.status, 400);
		const made = await (await fetch(`${trace.url}/api/trace/runs`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ scenario: 'timeout' })
		})).json();
		const earlyCancel = await fetch(`${trace.url}/api/trace/runs/${made.id}/cancel`, { method: 'POST', body: '{}' });
		assert.equal(earlyCancel.status, 409);
		const preview = await fetch(`${trace.url}/api/trace/runs/${made.id}/events`, { headers: { Accept: 'text/event-stream' } });
		assert.equal(preview.status, 200);
		assert.match(preview.headers.get('access-control-allow-origin'), /\*|http/);
	});
});

test('trace: server URL comes from Qt args, browser query, then local default', () => {
	assert.equal(
		traceServerUrl({ args: ['qml', '--server', 'http://127.0.0.1:9000/'], search: '?server=http://other' }),
		'http://127.0.0.1:9000'
	);
	assert.equal(traceServerUrl({ args: [], search: '?server=http://127.0.0.1:9999' }), 'http://127.0.0.1:9999');
	assert.equal(
		traceServerUrl({ args: [], search: '', location: { protocol: 'http:', hostname: '127.0.0.1' } }),
		'http://127.0.0.1:4178'
	);
	assert.equal(traceServerUrl({ args: ['--server', 'off'], search: '?server=http://x' }), '');
});
