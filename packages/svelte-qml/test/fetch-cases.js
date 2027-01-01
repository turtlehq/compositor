// What an app can expect from fetch, run against Qt's and Node's alike. Each
// case returns something to compare with `expected`. `base` is test/fetch-server.mjs.
import { readEvents } from '../src/net/events.js';
import { agentExpected, agentRun } from './agent-cases.js';

const stream = { accept: 'text/event-stream' };
const TICKS = [0, 1, 2, 3].map((i) => `data: 🐢 ${i}\n\n`).join('');
const text = async (promise) => (await promise).text();
const failure = async (work) => {
	try {
		await work();
		return 'no error';
	} catch (error) {
		return error?.name ?? String(error);
	}
};

export const cases = {
	'status and text': [async (base) => {
		const r = await fetch(`${base}/404`);
		return [r.status, r.statusText, r.ok, r.headers.get('X-A'), await r.text()];
	}, [404, 'Nope', false, '1, 2', 'missing']],
	json: [async (base) => {
		const r = await fetch(`${base}/echo?q=1#part`);
		const { method, url } = await r.json();
		return [r.ok, method, url, r.url === `${base}/echo?q=1`, r.redirected];
	}, [true, 'GET', '/echo?q=1', true, false]],
	'URL object': [(base) => text(fetch(new URL(`${base}/utf8`))), 'héllo 🐢'],
	'binary response': [async (base) => [...new Uint8Array(await (await fetch(`${base}/bin`)).arrayBuffer())], [0, 255, 128, 10, 13, 65]],
	'empty response': [async (base) => {
		const [a, b] = await Promise.all([fetch(`${base}/204`), fetch(`${base}/204`)]);
		return [a.status, await a.text(), (await b.arrayBuffer()).byteLength];
	}, [204, '', 0]],
	redirect: [async (base) => {
		const r = await fetch(`${base}/redirect`);
		return [r.redirected, r.url === `${base}/echo?r=1`, (await r.json()).url];
	}, [true, true, '/echo?r=1']],
	'invalid JSON': [async (base) => failure(async () => (await fetch(`${base}/utf8`)).json()), 'SyntaxError'],
	'read twice': [async (base) => {
		const r = await fetch(`${base}/utf8`);
		await r.text();
		return [r.bodyUsed, await failure(() => r.text())];
	}, [true, 'TypeError']],
	methods: [async (base) => {
		const seen = [];
		for (const method of ['get', 'POST', 'put', 'PATCH', 'DELETE', 'OPTIONS']) {
			const got = await (await fetch(`${base}/echo`, { method })).json();
			seen.push(`${got.method} ${got.hex}`);
		}
		const head = await fetch(`${base}/echo`, { method: 'HEAD' });
		return [...seen, head.status, await head.text()];
	}, ['GET ', 'POST ', 'PUT ', 'PATCH ', 'DELETE ', 'OPTIONS ', 200, '']],
	'text body': [async (base) => {
		const got = await (await fetch(`${base}/echo`, { method: 'POST', body: 'hé' })).json();
		return [got.hex, got.headers['content-type']];
	}, ['68c3a9', 'text/plain;charset=UTF-8']],
	'JSON body': [async (base) => {
		const got = await (await fetch(`${base}/echo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
		return [got.hex, got.headers['content-type'].split(';')[0]];
	}, ['7b7d', 'application/json']],
	'binary bodies': [async (base) => {
		const bytes = new Uint8Array([9, 0, 255, 128, 9]);
		const send = async (body) => (await (await fetch(`${base}/echo`, { method: 'PUT', body })).json()).hex;
		return [await send(bytes), await send(bytes.buffer), await send(bytes.subarray(1, 4))];
	}, ['0900ff8009', '0900ff8009', '00ff80']],
	'form body': [async (base) => {
		const got = await (await fetch(`${base}/echo`, { method: 'POST', body: new URLSearchParams([['a', '1'], ['b', '&']]) })).json();
		return [got.hex, got.headers['content-type'].split(';')[0]];
	}, ['613d3126623d253236', 'application/x-www-form-urlencoded']],
	'request headers': [async (base) => {
		const headers = new Headers({ 'X-One': ' 1 ' });
		headers.append('x-one', '2');
		const got = async (h) => (await (await fetch(`${base}/echo`, { headers: h })).json()).headers['x-one'];
		return [await got(headers), await got([['X-One', '3']]), await got({ 'x-one': '4' })];
	}, ['1, 2', '3', '4']],
	Headers: [() => {
		const h = new Headers([['B', '2'], ['a', '1']]);
		h.set('C', '3');
		h.delete('b');
		const seen = [];
		h.forEach((value, name) => seen.push([name, value]));
		return [[...h], [...h.keys()], [...h.values()], seen, h.has('A'), h.get('nope'), [...new Headers(h)].length];
	}, [[['a', '1'], ['c', '3']], ['a', 'c'], ['1', '3'], [['a', '1'], ['c', '3']], true, null, 2]],
	'bad headers': [async () => [
		await failure(() => new Headers({ 'a b': '1' })),
		await failure(() => new Headers({ a: '1\r\nb: 2' }))
	], ['TypeError', 'TypeError']],
	'made-up Response': [async () => {
		const r = new Response('{"é":1}', { status: 201, headers: { a: 'b' } });
		const bytes = new Uint8Array(await new Response('é').arrayBuffer());
		return [r.status, r.ok, r.headers.get('a'), await r.json(), [...bytes], await new Response(bytes).text()];
	}, [201, true, 'b', { é: 1 }, [195, 169], 'é']],
	'GET with a body': [(base) => failure(() => fetch(base, { body: 'x' })), 'TypeError'],
	'nothing listening': [() => failure(() => fetch('http://127.0.0.1:1/')), 'TypeError'],
	'connection dropped': [(base) => failure(() => fetch(`${base}/drop`)), 'TypeError'],
	'cut off halfway': [(base) => failure(async () => (await fetch(`${base}/half`)).text()), 'TypeError'],
	'abort before': [(base) => failure(() => fetch(`${base}/echo?never`, { signal: AbortSignal.abort() })), 'AbortError'],
	'abort during': [async (base) => {
		const controller = new AbortController();
		const request = failure(() => fetch(`${base}/slow?during`, { signal: controller.signal }));
		setTimeout(() => controller.abort(), 80);
		return [await request, controller.signal.aborted];
	}, ['AbortError', true]],
	'abort with a reason': [async (base) => {
		const controller = new AbortController();
		const request = failure(() => fetch(`${base}/slow`, { signal: controller.signal }));
		controller.abort({ name: 'mine' });
		return request;
	}, 'mine'],
	'abort after': [async (base) => {
		const controller = new AbortController();
		const r = await fetch(`${base}/utf8`, { signal: controller.signal });
		const body = await r.text();
		controller.abort();
		return body;
	}, 'héllo 🐢'],
	timeout: [(base) => failure(() => fetch(`${base}/slow`, { signal: AbortSignal.timeout(80) })), 'TimeoutError'],
	'any signal': [async (base) => {
		const controller = new AbortController();
		const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(80)]);
		const late = await failure(() => fetch(`${base}/slow`, { signal }));
		return [late, controller.signal.aborted, AbortSignal.any([AbortSignal.abort('x')]).reason];
	}, ['TimeoutError', false, 'x']],
	'resolves before the body is done': [async (base) => {
		const started = Date.now();
		const r = await fetch(`${base}/ticks?n=8`);
		const early = Date.now() - started < 300;
		return [early, r.bodyUsed, (await r.text()).split('\n\n').length];
	}, [true, false, 9]],
	'reads while it arrives': [async (base) => {
		const seen = [];
		for (const headers of [{}, stream]) {
			const r = await fetch(`${base}/ticks?n=4`, { headers });
			const reader = r.body.getReader();
			const decoder = new TextDecoder();
			let all = '';
			let pieces = 0;
			for (;;) {
				const { value, done } = await reader.read();
				if (done) break;
				pieces++;
				all += decoder.decode(value, { stream: true });
			}
			seen.push(all, pieces > 2, r.bodyUsed, r.body.locked);
		}
		return seen;
	}, [TICKS, true, true, true, TICKS, true, true, true]],
	'stream requests': [async (base) => {
		const ask = async (path, init = {}) => fetch(`${base}${path}`, { ...init, headers: { ...stream, ...init.headers } });
		const missing = await ask('/404');
		const moved = await ask('/redirect');
		const post = async (body) => (await (await ask('/echo', { method: 'POST', body, headers: { 'x-one': '1' } })).json());
		const sent = await post('hé 🐢');
		const bytes = [...new Uint8Array(await (await ask('/bin')).arrayBuffer())];
		return [
			missing.status, missing.statusText, missing.headers.get('x-a'), await missing.text(),
			moved.redirected, moved.url === `${base}/echo?r=1`,
			sent.hex, sent.headers['x-one'], (await post(new Uint8Array([0, 255, 128]))).hex, bytes,
			await failure(() => ask('/drop')), await failure(async () => (await ask('/half')).text()),
			await failure(() => ask('/ticks', { signal: AbortSignal.timeout(80) }).then((r) => r.text()))
		];
	}, [404, 'Nope', '1, 2', 'missing', true, true, '68c3a920f09f90a2', '1', '00ff80', [0, 255, 128, 10, 13, 65], 'TypeError', 'TypeError', 'TimeoutError']],
	'cancelling a stream closes it': [async (base) => {
		const open = (id, signal) => fetch(`${base}/ticks?id=${id}`, { headers: stream, signal });
		const byReader = (await open('reader')).body.getReader();
		await byReader.read();
		await byReader.cancel();
		const after = await byReader.read();
		const controller = new AbortController();
		const byAbort = (await open('abort', controller.signal)).body.getReader();
		await byAbort.read();
		controller.abort();
		const error = await failure(() => byAbort.read());
		await (await open('body')).body.cancel();
		// More than the six connections a server gets.
		const many = new AbortController();
		await Promise.all(Array.from({ length: 6 }, (_, i) => open(`many${i}`, many.signal)));
		many.abort();
		await new Promise((r) => setTimeout(r, 300));
		const left = await Promise.all(['reader', 'abort', 'body', 'many0', 'many5', 'nobody'].map((id) => text(fetch(`${base}/left?id=${id}`))));
		return [after.done, error, left.join(' ')];
	}, [true, 'AbortError', 'true true true true true false']],
	'body rules': [async (base) => {
		const r = await fetch(`${base}/utf8`);
		const reader = r.body.getReader();
		const locked = [await failure(() => r.text()), await failure(() => r.body.getReader()), await failure(() => r.body.cancel())];
		reader.releaseLock();
		const made = new Response('hé').body.getReader();
		const first = await made.read();
		return [...locked, await r.text(), [...first.value], (await made.read()).done, (await fetch(`${base}/204`)).body, new Response().body];
	}, ['TypeError', 'TypeError', 'TypeError', 'héllo 🐢', [104, 195, 169], true, null, null]],
	readEvents: [async (base) => {
		const seen = [];
		await readEvents(await fetch(`${base}/ticks?n=3`, { headers: stream }), (event) => seen.push(event.data));
		const all = [];
		const text = ': hi\r\nid: 7\r\nevent: note\r\ndata: a\r\ndata:b\r\n\r\nevent: empty\n\ndata\n\rdata: { "x": 1 }\r\rdata: unfinished';
		await readEvents(new Response(text), ({ type, data, id }) => all.push([type, data, id]));
		const stopped = failure(async () => readEvents(await fetch(`${base}/ticks?id=thrown`, { headers: stream }), () => { throw new RangeError('mine'); }));
		return [seen, all, await stopped];
	}, [['🐢 0', '🐢 1', '🐢 2'], [['note', 'a\nb', '7'], ['message', '', '7'], ['message', '{ "x": 1 }', '7']], 'RangeError']],
	TextDecoder: [async () => {
		const bytes = [[0x68, 0xc3, 0xa9, 0xf0, 0x9f, 0x90, 0xa2], [0xef, 0xbb, 0xbf, 0x61, 0xef, 0xbb, 0xbf], [0xc0, 0x80, 0x61], [0xe2, 0x82, 0x61], [0xf0, 0x9f, 0x90], [0xed, 0xa0, 0x80], [0xf5, 0xff, 0x62], [0xe0, 0x9f, 0xbf], [0xf4, 0x90, 0x80, 0x80]];
		const whole = bytes.map((b) => new TextDecoder().decode(new Uint8Array(b)));
		const split = bytes.map((b) => {
			const decoder = new TextDecoder('UTF-8');
			return b.map((x) => decoder.decode(new Uint8Array([x]), { stream: true })).join('') + decoder.decode();
		});
		const kept = new TextDecoder('utf-8', { ignoreBOM: true }).decode(new Uint8Array(bytes[1]));
		const part = new TextDecoder().decode(new Uint8Array([0xff, 0x68, 0x69, 0xff]).subarray(1, 3));
		return [whole, split.every((s, i) => s === whole[i]), kept.length, part, await failure(() => new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array([0xff]))), await failure(() => new TextDecoder('nope'))];
	}, [['hé🐢', 'a\ufeff', '\ufffd\ufffda', '\ufffda', '\ufffd', '\ufffd\ufffd\ufffd', '\ufffd\ufffdb', '\ufffd\ufffd\ufffd', '\ufffd\ufffd\ufffd\ufffd'], true, 3, 'hi', 'TypeError', 'RangeError']],
	'the agent demo': [agentRun, agentExpected],
	'signal listeners': [() => {
		const controller = new AbortController();
		const { signal } = controller;
		const seen = [];
		const removed = () => seen.push('removed');
		signal.onabort = () => seen.push('onabort');
		signal.addEventListener('abort', (event) => seen.push(event.type));
		signal.addEventListener('abort', removed);
		signal.removeEventListener('abort', removed);
		controller.abort('why');
		controller.abort('again');
		let thrown;
		try {
			signal.throwIfAborted();
		} catch (error) {
			thrown = error;
		}
		return [seen, signal.reason, thrown];
	}, [['onabort', 'abort'], 'why', 'why']],
	'many at once': [async (base) => {
		const all = await Promise.all(Array.from({ length: 20 }, (_, i) => fetch(`${base}/echo?n=${i}`).then((r) => r.json())));
		return all.every(({ url }, i) => url === `/echo?n=${i}`);
	}, true]
};

/** @returns {Promise<string[]>} what differs, one line each */
export async function differences(base) {
	const wrong = [];
	for (const [name, [run, expected]] of Object.entries(cases)) {
		let got;
		try {
			got = await run(base);
		} catch (error) {
			got = `threw ${error}`;
		}
		if (JSON.stringify(got) !== JSON.stringify(expected)) wrong.push(`${name}: ${JSON.stringify(got)} instead of ${JSON.stringify(expected)}`);
	}
	return wrong;
}
