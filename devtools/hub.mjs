// Sits between the running app, which polls POST /app for commands, and
// whoever asks, through POST /call. One app at a time: the newest wins.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { resolve } from 'node:path';

export const DEFAULT_PORT = 4320;
export const hubPort = () => Number(process.env.SVELTE_QML_DEVTOOLS_PORT) || DEFAULT_PORT;

const EDITOR_URL = process.env.SVELTE_QML_DEVTOOLS_EDITOR_URL;

const LOCAL = new Set(['127.0.0.1', 'localhost']);

async function readJson(req) {
	let body = '';
	for await (const chunk of req) body += chunk;
	return JSON.parse(body || '{}');
}

function send(res, status, body) {
	res.writeHead(status, { 'Content-Type': 'application/json' });
	res.end(JSON.stringify(body));
}

export function createHub({ holdMs = 20_000, appMs = 3_000, answerMs = 10_000, projectRoot = process.cwd() } = {}) {
	let session = 0;
	let nextCall = 1;
	let waiting = null; // the app's open request
	const queue = []; // commands no request has picked up yet
	const calls = new Map(); // call id -> { done, timer }
	let selection = null;
	const root = resolve(projectRoot);
	// What each element id stood for. A reload replaces everything in the app, so
	// this is kept here to find the same element again afterwards.
	const known = new Map();

	function finish(id, status, body) {
		const call = calls.get(id);
		if (!call) return;
		clearTimeout(call.timer);
		calls.delete(id);
		const queued = queue.findIndex((command) => command.id === id);
		if (queued >= 0) queue.splice(queued, 1);
		call.done(status, body);
	}

	function release(status, body) {
		if (!waiting) return;
		const { res, timer } = waiting;
		waiting = null;
		clearTimeout(timer);
		send(res, status, body);
	}

	function flush() {
		if (!waiting || queue.length === 0) return;
		const commands = queue.splice(0);
		for (const { id } of commands) {
			const call = calls.get(id);
			clearTimeout(call.timer);
			call.timer = setTimeout(() => finish(id, 504, { error: 'The app did not answer. It may have reloaded or be busy; try again.' }), answerMs);
		}
		for (const command of commands) {
			const was = known.get(command.params?.id);
			if (was) command.params = { ...command.params, was };
		}
		release(200, { session, commands });
	}

	async function onApp(req, res) {
		const { session: from, results = [], seen = {} } = await readJson(req);
		if (from == null) {
			release(410, {});
			session++;
			for (const id of known.keys()) if (Number(id.split('.')[0]) < session - 5) known.delete(id);
			// It has just started, so tell it its session before anything else.
			return send(res, 200, { session, commands: [] });
		}
		if (from !== session) return send(res, 410, {});
		for (const [id, was] of Object.entries(seen)) known.set(id, was);
		for (const { id, value, error } of results) finish(id, error ? 422 : 200, error ? { error } : { value });
		release(200, { session, commands: [] });
		const mine = { res, timer: setTimeout(() => waiting === mine && release(200, { session, commands: [] }), holdMs) };
		waiting = mine;
		res.on('close', () => {
			if (waiting !== mine) return;
			clearTimeout(mine.timer);
			waiting = null;
		});
		flush();
	}

	function selectedPayload() {
		if (!selection) {
			return {
				value: null,
				hint: 'Nothing selected. In the devtools window, press Cmd+Shift+C (Ctrl+Shift+C on Linux), click an element, or call pickMode with enabled true.'
			};
		}
		return { value: selection };
	}

	function editorUrl(file, line, column) {
		const abs = resolve(file);
		if (!abs.startsWith(root)) throw new Error('That path is outside the project.');
		if (EDITOR_URL) return EDITOR_URL.replace('{file}', abs).replace('{line}', String(line)).replace('{column}', String(column));
		return `cursor://file/${abs}:${line}:${column}`;
	}

	function openSelection({ which, index = 0 }) {
		if (!selection) throw new Error('Nothing is selected.');
		let target;
		if (which === 'source') {
			if (!selection.source) throw new Error('The selection has no written-at location.');
			target = selection.source;
		} else if (which === 'usedAt') {
			const used = selection.usedAt?.[index];
			if (!used) throw new Error('The selection has no used-at location.');
			target = used;
		} else throw new Error('which must be source or usedAt.');
		const url = editorUrl(target.file, target.line, target.column ?? 1);
		spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
		return { opened: url };
	}

	async function onSelection(req, res) {
		const { selection: next } = await readJson(req);
		selection = next ?? null;
		if (selection?.id) known.set(selection.id, describeWas(selection));
		send(res, 200, { ok: true });
	}

	function describeWas(payload) {
		return {
			kind: `${payload.tag} < ${payload.source?.file ?? ''}`,
			looks: `${payload.class ?? ''}\n${payload.text ?? ''}`,
			alike: 1,
			label: `<${payload.tag}>`
		};
	}

	async function onOpen(req, res) {
		try {
			send(res, 200, openSelection(await readJson(req)));
		} catch (error) {
			send(res, 422, { error: error.message });
		}
	}

	async function onCall(req, res) {
		const { method, params } = await readJson(req);
		if (method === 'selected') return send(res, 200, selectedPayload());
		if (method === 'openEditor') {
			try {
				return send(res, 200, { value: openSelection(params ?? {}) });
			} catch (error) {
				return send(res, 422, { error: error.message });
			}
		}
		const id = nextCall++;
		// Long enough to sit out a hot reload.
		const timer = setTimeout(() => finish(id, 503, { error: 'No app is connected. Is its window still open?' }), appMs);
		calls.set(id, { timer, done: (status, body) => send(res, status, body) });
		queue.push({ id, method, params });
		flush();
	}

	const server = createServer((req, res) => {
		// Any web page can reach a port on this machine. Pages always send Origin
		// with a POST, and a rebound domain shows in Host; the app sends neither.
		const host = (req.headers.host ?? '').replace(/:\d+$/, '');
		if (req.headers.origin || !LOCAL.has(host)) return send(res, 403, { error: 'Local tools only.' });
		const handle = req.method === 'POST' && { '/app': onApp, '/call': onCall, '/selection': onSelection, '/open': onOpen }[req.url];
		if (!handle) return send(res, 404, { error: 'POST /app, /call, /selection, or /open.' });
		handle(req, res).catch((error) => {
			if (!res.headersSent) send(res, 400, { error: error.message });
		});
	});

	return {
		getSelection: () => selection,
		listen: (port) => new Promise((resolve, reject) => {
			server.once('error', reject);
			server.listen(port, '127.0.0.1', () => resolve(server.address().port));
		}),
		close: () => {
			for (const id of [...calls.keys()]) finish(id, 503, { error: 'The devtools stopped.' });
			release(200, { session, commands: [] });
			server.close();
			server.closeAllConnections();
		}
	};
}

/** Ask the running app for something. Throws with a message worth showing. */
export async function call(method, params, port = hubPort()) {
	let response;
	try {
		response = await fetch(`http://127.0.0.1:${port}/call`, { method: 'POST', body: JSON.stringify({ method, params }) });
	} catch {
		throw new Error('The svelte-qml devtools are not running. Start them with `pnpm devtools` in lab/sandbox/svelte-qml.');
	}
	const body = await response.json();
	if (!response.ok) throw new Error(body.error);
	if (method === 'selected') return body;
	return body.value;
}
