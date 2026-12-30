import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { dayBucket, seedChats } from '../examples/agent/history.js';
import { serverTransport } from '../examples/agent/server.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

test('agent history: dayBucket groups local calendar days', () => {
	const noon = new Date(2026, 11, 27, 12, 0, 0).getTime();
	const todayMorning = new Date(2026, 11, 27, 8, 0, 0).getTime();
	const yesterdayNight = new Date(2026, 11, 26, 23, 0, 0).getTime();
	const older = new Date(2026, 11, 25, 12, 0, 0).getTime();
	assert.equal(dayBucket(todayMorning, noon), 'Today');
	assert.equal(dayBucket(yesterdayNight, noon), 'Yesterday');
	assert.equal(dayBucket(older, noon), 'Earlier');
	assert.equal(seedChats(noon)[1].messages.length, 60);
});

test('agent serverTransport: lists, opens, creates, and deletes chats', async () => {
	const store = new Map([
		['past-1', { id: 'past-1', title: 'Old chat', updatedAt: 1000, messages: [{ id: 'm1', role: 'user', parts: [{ type: 'text', text: 'hi' }] }] }],
	]);
	let next = 1;
	const server = createServer(async (req, res) => {
		const chunks = [];
		for await (const c of req) chunks.push(c);
		const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : null;
		const json = (status, val) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(val)); };
		if (req.url === '/api/auth/redeem') return json(200, { token: 'tok' });
		if (req.headers.authorization !== 'Bearer tok') return json(401, { error: 'unauthorized' });
		if (req.url === '/api/chats' && req.method === 'GET') {
			return json(200, { chats: [...store.values()].map(({ id, title, updatedAt }) => ({ id, title, updatedAt })) });
		}
		if (req.url === '/api/chats' && req.method === 'POST') {
			const id = `new-${next++}`;
			const chat = { id, title: 'New chat', updatedAt: 2000 + next, messages: [] };
			store.set(id, chat);
			return json(201, { chat: { id, title: chat.title, updatedAt: chat.updatedAt } });
		}
		const m = /^\/api\/chats\/([^/]+)(\/events)?$/.exec(req.url);
		if (m && !m[2] && req.method === 'DELETE') {
			store.delete(m[1]);
			return json(200, { ok: true });
		}
		if (m && m[2] === '/events') {
			const chat = store.get(m[1]);
			res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
			res.write(`data: ${JSON.stringify({ type: 'snapshot', messages: chat?.messages ?? [], status: 'ready', error: null })}\n\n`);
			return;
		}
		json(404, { error: 'not found' });
	});
	await new Promise((r) => server.listen(0, '127.0.0.1', r));
	const base = `http://127.0.0.1:${server.address().port}`;
	const events = [];
	const transport = serverTransport({ url: base, code: 'ok' });
	const until = async (fn) => {
		for (let i = 0; i < 100 && !fn(); i++) await new Promise((r) => setTimeout(r, 20));
		assert.ok(fn(), `timed out; events=${JSON.stringify(events).slice(-300)}`);
	};

	try {
		transport.start((ev) => events.push(ev));
		await until(() => events.some((e) => e.type === 'chats' && e.chats.some((c) => c.id === 'past-1')));

		transport.open('past-1');
		await until(() => events.some((e) => e.type === 'snapshot' && e.messages.length === 1 && e.messages[0].id === 'm1'));

		transport.create();
		await until(() => events.some((e) => e.type === 'chats' && e.activeId === 'new-2'));

		transport.remove('past-1');
		await until(() => !store.has('past-1'));
		transport.stop();
	} finally {
		server.closeAllConnections();
		server.close();
	}
});

test('agent history: sidebar, search, continue, long chat windowing, and delete in Qt', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'examples/agent/App.svelte',
		OUT_DIR: 'dist/agent-history',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false',
		QML_XHR_ALLOW_FILE_READ: '1'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout, stderr } = await run('qmltestrunner', ['-input', 'test/qml/tst_agent_history.qml'], { cwd, env, timeout: 60_000 }).catch((error) => error);
	assert.match(stdout, /, 0 failed/, stdout + stderr);
	assert.deepEqual(
		(stdout + stderr).split('\n').filter((line) => /svelte-qml:.*(Error|Cannot|Unable)|TypeError|Binding loop/.test(line)),
		[]
	);
});

