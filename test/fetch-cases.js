// What an app can expect from fetch, run against Qt's and Node's alike. Each
// case returns something to compare with `expected`. `base` is test/fetch-server.mjs.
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
