// Headers and Response for Qt, and a body that can be read while it arrives.
import { TextDecoder } from './text.js';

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

export function toBuffer(body) {
	if (body instanceof ArrayBuffer) return body;
	// Qt would send a Uint8Array as the text "1,2,3".
	if (ArrayBuffer.isView(body)) return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);
	return null;
}

function encode(text) {
	return fromBinaryString(unescape(encodeURIComponent(text)));
}

/** One byte per character, which is how bytes get to and from a QML worker. */
export function fromBinaryString(text) {
	const bytes = new Uint8Array(text.length);
	for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
	return bytes;
}

export function toBinaryString(buffer) {
	let text = '';
	for (const byte of new Uint8Array(buffer)) text += String.fromCharCode(byte);
	return text;
}

/**
 * A body on its way in. `take()` returns the bytes not taken yet, `text()` all
 * of it as text, and `cancel()` stops the request behind it.
 */
export class Incoming {
	constructor({ take, text, cancel = () => {} }) {
		this.take = take;
		this.text = text ?? (() => new TextDecoder().decode(take()));
		this.cancel = cancel;
		this.ended = false;
		this.failure = null;
		this._waiting = [];
	}
	/** More arrived. */
	wake() {
		const waiting = this._waiting;
		this._waiting = [];
		for (const go of waiting) go();
	}
	/** @param {{ reason: any } | null} failure */
	end(failure = null) {
		if (this.ended) return;
		this.ended = true;
		this.failure = failure;
		this.wake();
	}
	change() {
		return new Promise((go) => this._waiting.push(go));
	}
}

function given(body) {
	let bytes = typeof body === 'string' ? encode(body) : new Uint8Array(toBuffer(body));
	const incoming = new Incoming({
		take() {
			const all = bytes;
			bytes = new Uint8Array(0);
			return all;
		},
		text: typeof body === 'string' ? () => body : undefined
	});
	incoming.end();
	return incoming;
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
		this._incoming = body === null ? null : body instanceof Incoming ? body : given(body);
		this.body = this._incoming && new Body(this);
	}
	text() { return this._whole((incoming) => incoming.text()); }
	json() { return this._whole((incoming) => JSON.parse(incoming.text())); }
	arrayBuffer() { return this._whole((incoming) => toBuffer(incoming.take())); }
	blob() { return Promise.reject(new TypeError('response.blob() does not work in Qt; use arrayBuffer()')); }
	formData() { return Promise.reject(new TypeError('response.formData() does not work in Qt')); }

	async _whole(how) {
		if (this.bodyUsed || this.body?.locked) throw new TypeError('Body has already been read');
		const incoming = this._incoming ?? given('');
		if (this._incoming) this.bodyUsed = true;
		while (!incoming.ended) await incoming.change();
		if (incoming.failure) throw incoming.failure.reason;
		return how(incoming);
	}
}

/** The part of a browser's ReadableStream that reading a body needs. */
class Body {
	constructor(response) {
		this._response = response;
		this.locked = false;
	}

	getReader({ mode } = {}) {
		if (mode !== undefined) throw new TypeError(`getReader: mode '${mode}' does not work in Qt`);
		if (this.locked) throw new TypeError('The body already has a reader');
		this.locked = true;
		return new Reader(this);
	}

	async cancel() {
		if (this.locked) throw new TypeError('The body has a reader; cancel that instead');
		this._cancel();
	}

	_cancel() {
		this._response.bodyUsed = true;
		const incoming = this._response._incoming;
		if (incoming.ended && !incoming.failure) incoming.take();
		if (!incoming.ended) incoming.cancel();
	}
}

class Reader {
	constructor(body) {
		this._body = body;
	}

	async read() {
		if (!this._body) throw new TypeError('This reader was released');
		const response = this._body._response;
		response.bodyUsed = true;
		const incoming = response._incoming;
		for (;;) {
			if (incoming.failure) throw incoming.failure.reason;
			const value = incoming.take();
			if (value.length) return { value, done: false };
			if (incoming.ended) return { value: undefined, done: true };
			await incoming.change();
		}
	}

	async cancel() {
		if (!this._body) throw new TypeError('This reader was released');
		this._body._cancel();
	}

	releaseLock() {
		if (this._body) this._body.locked = false;
		this._body = null;
	}
}
