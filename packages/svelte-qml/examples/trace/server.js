// Local replay server for the trace demo. Plays the recorded LaneRunEvent
// scenarios over SSE and accepts approve, decline, and cancel actions.
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPROVAL_PREVIEW, cancelledEnvelope, declinedEnvelope, planFor } from './scenarios.js';

const SCENARIOS = new Set(['pass', 'verify-fail', 'timeout']);
const MAX_BODY = 64 * 1024;

function setCors(req, res) {
	res.setHeader('Access-Control-Allow-Origin', '*');
	res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
	res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Last-Event-ID');
}

function sendJson(res, status, value) {
	res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
	res.end(JSON.stringify(value));
}

async function readJson(req) {
	const chunks = [];
	let total = 0;
	for await (const chunk of req) {
		total += chunk.length;
		if (total > MAX_BODY) throw new Error('Body too large');
		chunks.push(chunk);
	}
	if (!chunks.length) return {};
	try {
		return JSON.parse(Buffer.concat(chunks).toString('utf8'));
	} catch {
		throw new Error('Invalid JSON');
	}
}

export function createTraceServer({ port = 0, host = '127.0.0.1', delayScale = 1 } = {}) {
	const runs = new Map();
	let nextRun = 1;
	let closing = false;

	function clearTimers(run) {
		for (const timer of run.timers) clearTimeout(timer);
		run.timers.clear();
		if (run.keepAlive) {
			clearInterval(run.keepAlive);
			run.keepAlive = null;
		}
	}

	function emit(run, event) {
		if (run.done) return;
		const id = run.log.length + 1;
		run.log.push({ id, event });
		const payload = `id: ${id}\ndata: ${JSON.stringify(event)}\n\n`;
		for (const subscriber of run.subs) {
			try {
				subscriber.write(payload);
			} catch {}
		}
		if (event.type !== 'run-finished') return;
		run.done = true;
		run.state = 'done';
		clearTimers(run);
		for (const subscriber of run.subs) {
			try {
				subscriber.end();
			} catch {}
		}
		run.subs.clear();
	}

	function schedule(run, plan) {
		let elapsed = 0;
		for (const item of plan) {
			elapsed += Math.max(0, Number(item.delay) || 0) * delayScale;
			const timer = setTimeout(() => {
				run.timers.delete(timer);
				if (closing || run.done) return;
				emit(run, item.event);
			}, elapsed);
			run.timers.add(timer);
		}
	}

	function createRun(scenario, requestedId) {
		const id = requestedId && !runs.has(requestedId) ? String(requestedId) : `trace-${nextRun++}`;
		const run = {
			id,
			scenario,
			state: 'awaiting',
			done: false,
			log: [],
			subs: new Set(),
			timers: new Set(),
			keepAlive: null
		};
		runs.set(id, run);
		emit(run, { type: 'approval-needed', preview: APPROVAL_PREVIEW });
		return run;
	}

	function action(run, name) {
		if (name === 'approve') {
			if (run.state !== 'awaiting') return { status: 409, error: `Run is ${run.state}, not awaiting approval` };
			run.state = 'running';
			schedule(run, planFor(run.scenario));
			return { status: 202, value: { ok: true, state: run.state } };
		}
		if (name === 'decline') {
			if (run.state !== 'awaiting') return { status: 409, error: `Run is ${run.state}, not awaiting approval` };
			run.state = 'declined';
			emit(run, { type: 'approval-declined', reason: 'declined' });
			emit(run, { type: 'run-finished', envelope: declinedEnvelope() });
			return { status: 202, value: { ok: true, state: 'declined' } };
		}
		if (name === 'cancel') {
			if (run.state !== 'running') return { status: 409, error: `Run is ${run.state}, not running` };
			run.state = 'cancelling';
			clearTimers(run);
			emit(run, { type: 'run-cancelled', reason: 'cancel' });
			emit(run, { type: 'run-finished', envelope: cancelledEnvelope() });
			return { status: 202, value: { ok: true, state: 'cancelled' } };
		}
		return { status: 404, error: 'Unknown action' };
	}

	function openStream(req, res, run) {
		const lastId = Number(req.headers['last-event-id'] ?? 0) || 0;
		setCors(req, res);
		res.writeHead(200, {
			'Content-Type': 'text/event-stream; charset=utf-8',
			'Cache-Control': 'no-cache, no-transform',
			Connection: 'keep-alive'
		});
		res.flushHeaders?.();
		for (const record of run.log) {
			if (record.id > lastId) {
				res.write(`id: ${record.id}\ndata: ${JSON.stringify(record.event)}\n\n`);
			}
		}
		if (run.done) {
			res.end();
			return;
		}
		run.subs.add(res);
		if (!run.keepAlive) {
			run.keepAlive = setInterval(() => {
				for (const subscriber of run.subs) {
					try {
						subscriber.write(': keep-alive\n\n');
					} catch {}
				}
			}, 15000);
			run.keepAlive.unref?.();
		}
		req.on('close', () => {
			run.subs.delete(res);
			if (!run.subs.size && run.keepAlive) {
				clearInterval(run.keepAlive);
				run.keepAlive = null;
			}
		});
	}

	const server = createServer(async (req, res) => {
		setCors(req, res);
		const url = new URL(req.url ?? '/', 'http://localhost');
		const path = url.pathname;
		if (req.method === 'OPTIONS') {
			res.writeHead(204);
			res.end();
			return;
		}
		if (req.method === 'GET' && path === '/api/trace/health') {
			sendJson(res, 200, { ok: true });
			return;
		}
		if (req.method === 'POST' && path === '/api/trace/runs') {
			let body;
			try {
				body = await readJson(req);
			} catch (error) {
				sendJson(res, 400, { error: error.message });
				return;
			}
			const scenario = String(body.scenario ?? 'pass');
			if (!SCENARIOS.has(scenario)) {
				sendJson(res, 400, { error: `Unknown scenario: ${scenario}` });
				return;
			}
			const run = createRun(scenario, body.runId);
			sendJson(res, 201, { id: run.id, scenario: run.scenario });
			return;
		}
		const eventsMatch = /^\/api\/trace\/runs\/([^/]+)\/events$/.exec(path);
		if (req.method === 'GET' && eventsMatch) {
			const run = runs.get(decodeURIComponent(eventsMatch[1]));
			if (!run) {
				sendJson(res, 404, { error: 'Run not found' });
				return;
			}
			openStream(req, res, run);
			return;
		}
		const actionMatch = /^\/api\/trace\/runs\/([^/]+)\/(approve|decline|cancel)$/.exec(path);
		if (req.method === 'POST' && actionMatch) {
			const run = runs.get(decodeURIComponent(actionMatch[1]));
			if (!run) {
				sendJson(res, 404, { error: 'Run not found' });
				return;
			}
			try {
				await readJson(req);
			} catch (error) {
				sendJson(res, 400, { error: error.message });
				return;
			}
			const result = action(run, actionMatch[2]);
			if (result.error) sendJson(res, result.status, { error: result.error });
			else sendJson(res, result.status, result.value);
			return;
		}
		sendJson(res, 404, { error: 'Not found' });
	});

	const api = {
		server,
		get url() {
			const address = server.address();
			return address && typeof address === 'object' ? `http://${host}:${address.port}` : '';
		},
		async listen(listenPort = port, listenHost = host) {
			await new Promise((resolveListen, reject) => {
				const fail = (error) => reject(error);
				server.once('error', fail);
				server.listen(listenPort, listenHost, () => {
					server.off('error', fail);
					resolveListen();
				});
			});
			return api.url;
		},
		async close() {
			closing = true;
			for (const run of runs.values()) {
				clearTimers(run);
				for (const subscriber of run.subs) {
					try {
						subscriber.end();
					} catch {}
				}
				run.subs.clear();
			}
			runs.clear();
			server.closeAllConnections?.();
			await new Promise((resolveClose) => server.close(() => resolveClose()));
		}
	};
	return api;
}

function parseArgs(argv) {
	const option = (name, fallback) => {
		const at = argv.indexOf(name);
		return at >= 0 && at + 1 < argv.length ? argv[at + 1] : fallback;
	};
	return {
		port: Number(option('--port', process.env.TRACE_PORT ?? '4178')),
		host: option('--host', '127.0.0.1'),
		delayScale: Number(option('--delay-scale', '1'))
	};
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
	const options = parseArgs(process.argv.slice(2));
	const trace = createTraceServer(options);
	const url = await trace.listen(options.port, options.host);
	console.log(`Trace replay server on ${url}`);
	const stop = async () => {
		await trace.close();
		process.exit(0);
	};
	process.on('SIGINT', stop);
	process.on('SIGTERM', stop);
}
