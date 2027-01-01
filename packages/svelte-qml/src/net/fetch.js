// fetch for Qt, on its XMLHttpRequest. build.mjs injects it into Qt bundles that
// use it; the browser keeps its own. What Qt can't do throws.
import { resolveUrl } from './url.js';
import { Headers, Incoming, Response, toBuffer } from './response.js';
import { viaRequest, viaWorker } from './transport.js';
import { openRequests } from '../qt.js';

const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

function refuseWhatQtCannotDo({ redirect = 'follow', credentials, integrity, cache }) {
	if (redirect !== 'follow') throw new TypeError(`fetch: Qt always follows redirects, so redirect: '${redirect}' can't work`);
	if (credentials === 'omit') throw new TypeError("fetch: Qt always sends its stored cookies, so credentials: 'omit' can't work");
	if (integrity) throw new TypeError('fetch: Qt cannot check integrity');
	if (cache === 'only-if-cached') throw new TypeError("fetch: Qt has no cache, so cache: 'only-if-cached' can't work");
}

/** What to send, and the Content-Type it gets if the caller set none. */
function prepareBody(body) {
	if (body == null) return {};
	if (typeof body === 'string') return { body, type: 'text/plain;charset=UTF-8' };
	if (body instanceof URLSearchParams) return { body: String(body), type: 'application/x-www-form-urlencoded;charset=UTF-8' };
	const buffer = toBuffer(body);
	// Without a type of its own, Qt would call binary data text/plain.
	if (buffer) return { body: buffer, type: 'application/octet-stream' };
	throw new TypeError('fetch: the body must be a string, ArrayBuffer, typed array or URLSearchParams. For an object, use JSON.stringify()');
}

function parseHeaders(text) {
	const headers = new Headers();
	for (const line of text.split('\r\n')) {
		const at = line.indexOf(':');
		if (at > 0) headers.append(line.slice(0, at), line.slice(at + 1));
	}
	return headers;
}

export function fetch(input, init = {}) {
	// Anything thrown in here rejects the promise.
	return new Promise((resolve, reject) => {
		if (typeof input === 'object' && !(input instanceof URL)) throw new TypeError('fetch: Request objects do not work in Qt; pass the URL and options');
		const url = resolveUrl(input);
		const named = String(init.method ?? 'GET');
		const method = METHODS.includes(named.toUpperCase()) ? named.toUpperCase() : named;
		if (!METHODS.includes(method)) throw new TypeError(`fetch: Qt cannot send a ${method} request`);
		refuseWhatQtCannotDo(init);
		const { body, type } = prepareBody(init.body);
		if (body !== undefined && (method === 'GET' || method === 'HEAD')) throw new TypeError(`fetch: a ${method} request cannot have a body`);
		if (body !== undefined && method === 'DELETE') throw new TypeError('fetch: Qt drops the body of a DELETE request');
		const headers = new Headers(init.headers);
		if (type && !headers.has('content-type')) headers.set('content-type', type);
		const { signal } = init;
		signal?.throwIfAborted();

		let incoming = null;
		// Aborting can fire one more event, which must not count.
		let open = true;
		let stop;
		const close = () => {
			open = false;
			openRequests.delete(cancel);
			signal?.removeEventListener('abort', onAbort);
		};
		const cancel = () => {
			close();
			stop();
		};
		const fail = (reason) => {
			reject(reason);
			incoming?.end({ reason });
		};
		const onAbort = () => {
			cancel();
			fail(signal.reason);
		};

		const streams = /\btext\/event-stream\b/i.test(headers.get('accept') ?? '') && init.credentials !== 'include';
		stop = (streams ? viaWorker : viaRequest)({ method, url, headers: [...headers], body }, {
			head(info, received) {
				if (!open) return;
				incoming = new Incoming({
					...received,
					cancel() {
						cancel();
						incoming.end();
					}
				});
				const empty = method === 'HEAD' || info.status === 204 || info.status === 205 || info.status === 304;
				const response = new Response(empty ? null : incoming, { status: info.status, statusText: info.statusText, headers: parseHeaders(info.headers) });
				response.type = 'basic';
				response.url = info.url.replace(/#.*$/, '');
				response.redirected = response.url !== url;
				resolve(response);
			},
			data() {
				if (open) incoming.wake();
			},
			end(ok) {
				if (!open) return;
				close();
				if (ok) incoming.end();
				else fail(new TypeError(`fetch failed: ${url}`));
			}
		});
		openRequests.add(cancel);
		signal?.addEventListener('abort', onAbort);
	});
}
