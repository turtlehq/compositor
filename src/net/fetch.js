// fetch for Qt, on its XMLHttpRequest. build.mjs injects these names into Qt
// bundles that use them; the browser keeps its own. What Qt can't do throws,
// except for response.body: streaming is not there yet, so it is undefined.
import { resolveUrl } from './url.js';
import { openRequests } from '../qt.js';

const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

export class Headers {
	constructor(init) {
		this._map = new Map();
		if (init == null) return;
		const pairs = typeof init[Symbol.iterator] === 'function' ? init : Object.entries(init);
		for (const [name, value] of pairs) this.append(name, value);
	}
	append(name, value) {
		const had = this.get(name);
		this.set(name, had === null ? value : `${had}, ${clean(value)}`);
	}
	set(name, value) { this._map.set(key(name), clean(value)); }
	get(name) { return this._map.get(key(name)) ?? null; }
	has(name) { return this._map.has(key(name)); }
	delete(name) { this._map.delete(key(name)); }
	forEach(fn, self) { for (const [name, value] of this) fn.call(self, value, name, this); }
	entries() { return [...this._map].sort(([a], [b]) => (a < b ? -1 : 1))[Symbol.iterator](); }
	keys() { return [...this].map(([name]) => name)[Symbol.iterator](); }
	values() { return [...this].map(([, value]) => value)[Symbol.iterator](); }
	[Symbol.iterator]() { return this.entries(); }
}

function key(name) {
	const text = String(name);
	if (!/^[!#$%&'*+\-.^_`|~0-9a-z]+$/i.test(text)) throw new TypeError(`Invalid header name: "${text}"`);
	return text.toLowerCase();
}

// Qt would send a line break as it is, which lets a value add headers.
function clean(value) {
	const text = String(value).trim();
	if (/[\0\r\n]/.test(text)) throw new TypeError('A header value cannot contain a line break');
	return text;
}

export class Response {
	constructor(body = null, { status = 200, statusText = '', headers } = {}) {
		this.status = status;
		this.statusText = statusText;
		this.ok = status >= 200 && status < 300;
		this.headers = new Headers(headers);
		this.url = '';
		this.redirected = false;
		this.type = 'default';
		this.bodyUsed = false;
		// Qt gives both forms of what it received, so nothing is decoded here.
		this._text = () => (typeof body === 'string' ? body : body === null ? '' : decode(toBuffer(body)));
		this._buffer = () => (typeof body === 'string' ? encode(body) : body === null ? new ArrayBuffer(0) : toBuffer(body));
	}
	text() { return this._read(this._text); }
	arrayBuffer() { return this._read(this._buffer); }
	json() { return this._read(() => JSON.parse(this._text())); }
	blob() { return Promise.reject(new TypeError('response.blob() does not work in Qt; use arrayBuffer()')); }
	formData() { return Promise.reject(new TypeError('response.formData() does not work in Qt')); }
	_read(how) {
		return new Promise((resolve) => {
			if (this.bodyUsed) throw new TypeError('Body has already been read');
			this.bodyUsed = true;
			resolve(how());
		});
	}
}

function toBuffer(body) {
	if (body instanceof ArrayBuffer) return body;
	// Qt would send a Uint8Array as the text "1,2,3".
	if (ArrayBuffer.isView(body)) return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);
	return null;
}

function encode(text) {
	const bytes = unescape(encodeURIComponent(text));
	const out = new Uint8Array(bytes.length);
	for (let i = 0; i < bytes.length; i++) out[i] = bytes.charCodeAt(i);
	return out.buffer;
}

function decode(buffer) {
	let bytes = '';
	for (const byte of new Uint8Array(buffer)) bytes += String.fromCharCode(byte);
	return decodeURIComponent(escape(bytes));
}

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

		const xhr = new XMLHttpRequest();
		// Aborting fires one more state change, which must not count.
		let open = true;
		const close = () => {
			open = false;
			openRequests.delete(cancel);
			signal?.removeEventListener('abort', onAbort);
		};
		// Qt drops the answer but keeps the connection until the server is done
		// (QTBUG-73438). Over HTTP/1.1 six of those hold up new requests to that
		// server. When the app stops, nobody is left to tell.
		const cancel = () => {
			close();
			xhr.abort();
		};
		const onAbort = () => {
			cancel();
			reject(signal.reason);
		};

		xhr.onreadystatechange = () => {
			if (!open || xhr.readyState !== 4) return;
			close();
			if (xhr.status === 0) reject(new TypeError(`fetch failed: ${url}`));
			else resolve(received(xhr, url));
		};
		xhr.open(method, url);
		xhr.responseType = 'arraybuffer';
		for (const [name, value] of headers) xhr.setRequestHeader(name, value);
		openRequests.add(cancel);
		signal?.addEventListener('abort', onAbort);
		// send(undefined) would send the word "undefined".
		if (body === undefined) xhr.send();
		else xhr.send(body);
	});
}

function received(xhr, url) {
	const headers = new Headers();
	for (const line of xhr.getAllResponseHeaders().split('\r\n')) {
		const at = line.indexOf(':');
		if (at > 0) headers.append(line.slice(0, at), line.slice(at + 1));
	}
	const response = new Response(null, { status: xhr.status, statusText: xhr.statusText, headers });
	response.type = 'basic';
	response.url = String(xhr.responseURL).replace(/#.*$/, '');
	response.redirected = response.url !== url;
	response._text = () => xhr.responseText;
	response._buffer = () => {
		// Qt throws here when there was nothing to receive.
		try {
			return xhr.response ?? new ArrayBuffer(0);
		} catch {
			return new ArrayBuffer(0);
		}
	};
	return response;
}
