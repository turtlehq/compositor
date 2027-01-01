/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- Bun.serve / Bun globals are not typed in the app tsconfig.
// Transport smoke: `bun src/routes/compositor/transport.smoke.ts`.
//
// Spins a mock of the supervisor's graph HTTP surface (backed by the in-memory
// client), then exercises the transport-backed client end to end: connect,
// create, update-in-place, atomic delta, list, SSE mutations, ops.

import { createGraphClient } from './graph.js';
import { createTrellisGraphClient } from './transport.js';

const backing = createGraphClient();

const server = Bun.serve({
	port: 0,
	async fetch(req) {
		const url = new URL(req.url);
		const path = url.pathname;

		if (path === '/graph/mutate' && req.method === 'POST') {
			const body = await req.json();
			await backing.applyDelta(body.kind ?? 'addFacts', body, body.tag ?? {});
			return Response.json({ hash: `op:${backing.opCount()}` });
		}
		if (path.startsWith('/graph/entity/')) {
			const id = decodeURIComponent(path.slice('/graph/entity/'.length));
			const view = backing.view(id);
			return view ? Response.json(view) : new Response('no such entity\n', { status: 404 });
		}
		if (path === '/graph/entities') {
			const type = url.searchParams.get('type');
			return Response.json(type ? backing.list(type) : []);
		}
		if (path === '/graph/stats') return Response.json({ ops: backing.opCount() });
		if (path === '/graph/ops') {
			return Response.json(backing.recentOps(Number(url.searchParams.get('limit') ?? 1)));
		}
		if (path === '/graph/events') {
			let off = () => {};
			const stream = new ReadableStream({
				start(controller) {
					const send = (evt) => {
						try {
							controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(evt)}\n\n`));
						} catch {
							// stream closed
						}
					};
					send({ type: 'connected' });
					off = backing.onMutation(send);
				},
				cancel() {
					off();
				}
			});
			return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
		}
		return new Response('not found\n', { status: 404 });
	}
});

const client = createTrellisGraphClient({
	baseUrl: `http://127.0.0.1:${server.port}`,
	agentId: 'agent:test',
	sessionId: 'session:test'
});

// 0. connect fills the mirror (empty here)
await client.connect();
if (client.view('space:main') !== null) throw new Error('mirror not empty at start');
if (client.list('Space').length !== 0) throw new Error('list not empty at start');

// 1. upsertEntity creates (type fact + attrs + links in one op)
await client.upsertEntity('space:main', 'Space', { title: 'Main', root: 'pane:p1' }, [
	{ attribute: 'on', targetEntityId: 'machine:turtleos' }
]);
let view = client.view('space:main');
if (!view || view.type !== 'Space' || view.title !== 'Main') {
	throw new Error(`create: ${JSON.stringify(view)}`);
}
if (!view.links?.some((l) => l.on === 'machine:turtleos')) throw new Error('link missing');

// 2. upsertEntity updates in place (delete-old + add-new, no accumulation)
await client.upsertEntity('space:main', 'Space', { title: 'Desktop 1' });
view = client.view('space:main');
if (view.title !== 'Desktop 1') throw new Error(`update: ${view.title}`);

// 3. applyDelta is atomic and updates the mirror
await client.applyDelta('addFacts', {
	facts: [
		{ e: 'pane:p1', a: 'type', v: 'Pane' },
		{ e: 'pane:p1', a: 'tabs', v: ['surface:a', 'surface:b'] }
	]
});
view = client.view('pane:p1');
if (view.type !== 'Pane' || view.tabs?.[0] !== 'surface:a') {
	throw new Error(`delta: ${JSON.stringify(view)}`);
}

// 4. list is served from the mirror
if (!client.list('Space').some((s) => s.id === 'space:main'))
	throw new Error('list missed space:main');

// 5. SSE: a mutation from elsewhere refreshes the mirror and notifies
let seen = 0;
const off = client.onMutation(() => {
	seen += 1;
});
await new Promise((r) => setTimeout(r, 50));
await backing.applyDelta('addFacts', { facts: [{ e: 'pane:p1', a: 'activeTab', v: 'surface:a' }] });
await new Promise((r) => setTimeout(r, 200));
off();
if (seen < 1) throw new Error(`no mutation event over SSE (${seen})`);
if (client.view('pane:p1')?.activeTab !== 'surface:a') {
	throw new Error('SSE did not refresh the mirror');
}

// 6. ops surface
if ((await client.opCount()) < 4) throw new Error('opCount too low');
if ((await client.recentOps(2)).length !== 2) throw new Error('recentOps shape');

server.stop(true);
console.log('transport smoke: ok');
process.exit(0);
