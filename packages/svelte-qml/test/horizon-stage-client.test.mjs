import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createStageClient, DEFAULT_STAGE_PORT, resolveStageHubUrl } from '../devtools/stage-client.mjs';

function startFakeStageHub(handler) {
	const received = [];
	const server = http.createServer((req, res) => {
		const chunks = [];
		req.on('data', (c) => chunks.push(c));
		req.on('end', () => {
			const payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
			received.push(payload);
			const reply = handler(payload);
			res.writeHead(reply.status ?? 200, { 'content-type': 'application/json' });
			res.end(JSON.stringify(reply.body));
		});
	});
	return new Promise((resolve) => {
		server.listen(0, '127.0.0.1', () => {
			const { port } = server.address();
			resolve({
				port,
				url: `http://127.0.0.1:${port}`,
				received,
				close: () => new Promise((r) => server.close(r))
			});
		});
	});
}

test('resolveStageHubUrl normalizes explicit url and port', () => {
	assert.equal(resolveStageHubUrl({ url: 'http://127.0.0.1:4399///' }), 'http://127.0.0.1:4399');
	assert.equal(resolveStageHubUrl({ port: 4410 }), 'http://127.0.0.1:4410');
	assert.equal(DEFAULT_STAGE_PORT, 4320);
});

test('createStageClient calls hub endpoints with actor/origin attribution and dryRun/expectedRevision', async () => {
	const hub = await startFakeStageHub(({ method, params }) => {
		if (method === 'stageSnapshot') return { body: { value: { activeDesk: 0, stageRevision: 3 } } };
		if (method === 'stageCommands') return { body: { value: [{ id: 'workspace.create' }] } };
		if (method === 'stageAudit') return { body: { value: [{ requestId: 'req_1' }] } };
		if (method === 'trellisSync') return { body: { value: { ok: true, direction: params.direction } } };
		if (method === 'runStageCommand') {
			return {
				body: {
					value: {
						ok: true,
						data: { echoed: params.command, args: params.args },
						meta: { actor: params.actor, origin: params.origin, dryRun: params.dryRun }
					}
				}
			};
		}
		return { status: 422, body: { error: `Unknown method ${method}` } };
	});

	try {
		const client = createStageClient({ port: hub.port, actor: 'turtle-agent', origin: 'agent' });
		const snap = await client.snapshot();
		assert.equal(snap.ok, true);
		assert.equal(snap.value.stageRevision, 3);

		const cmds = await client.listCommands();
		assert.equal(cmds.ok, true);
		assert.equal(cmds.value[0].id, 'workspace.create');

		const run = await client.runCommand(
			'settings.patch',
			{ patch: { material: 'solid' } },
			{ dryRun: true, expectedRevision: 3 }
		);
		assert.equal(run.ok, true);
		assert.equal(run.value.meta.actor, 'turtle-agent');
		assert.equal(run.value.meta.origin, 'agent');
		assert.equal(run.value.meta.dryRun, true);
		assert.equal(run.value.data.args.expectedRevision, 3);

		const probs = await client.problems();
		assert.equal(probs.ok, true);
		assert.equal(probs.value.data.echoed, 'problems.list');

		const undo = await client.undo({ dryRun: true });
		assert.equal(undo.ok, true);
		assert.equal(undo.value.data.echoed, 'stage.undo');

		const sync = await client.trellisSync('pull');
		assert.equal(sync.ok, true);
		assert.equal(sync.value.direction, 'pull');

		const audit = await client.audit();
		assert.equal(audit.ok, true);
		assert.equal(audit.value.length, 1);
	} finally {
		await hub.close();
	}
});

test('createStageClient returns typed offline and hubError envelopes on failure', async () => {
	const offlineClient = createStageClient({ url: 'http://127.0.0.1:1', timeoutMs: 250 });
	const res = await offlineClient.snapshot();
	assert.equal(res.ok, false);
	assert.equal(res.error.code, 'offline');
	assert.match(res.error.message, /unreachable/);

	const hub = await startFakeStageHub(() => ({ status: 503, body: { error: 'No app is connected.' } }));
	try {
		const disconnected = createStageClient({ url: hub.url });
		const r503 = await disconnected.snapshot();
		assert.equal(r503.ok, false);
		assert.equal(r503.error.code, 'offline');
		assert.match(r503.error.message, /No app is connected/);
	} finally {
		await hub.close();
	}
});
