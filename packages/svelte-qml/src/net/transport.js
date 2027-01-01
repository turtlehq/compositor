// The two ways a request leaves Qt. Each takes the request and what to call:
//   head({ status, statusText, headers, url }, { take, text })  once
//   data()                                                       more arrived
//   end(ok)                                                      once
// and returns what stops it. A browser answers when the headers are in. Here it
// is the first data, because Qt doesn't know the final URL before that.
import { holder } from '../qt.js';
import { fromBinaryString, toBinaryString } from './response.js';

/**
 * The ordinary way. Cookies and connections are shared with the whole app. But
 * after abort() Qt keeps the connection until the server is done (QTBUG-73438),
 * and over HTTP/1.1 six of those hold up new requests to that server.
 */
export function viaRequest({ method, url, headers, body }, { head, data, end }) {
	const xhr = new XMLHttpRequest();
	let taken = 0;
	const received = {
		take() {
			let all;
			// Qt throws here when there was nothing to receive.
			try {
				all = xhr.response;
			} catch {}
			const bytes = new Uint8Array(all ?? 0).subarray(taken);
			taken += bytes.length;
			return bytes;
		},
		// Quicker than decoding the bytes here.
		text: () => xhr.responseText
	};
	let answered = false;
	xhr.onreadystatechange = () => {
		if (xhr.readyState < 3) return;
		if (xhr.status === 0) return void (xhr.readyState === 4 && end(false));
		if (!answered) {
			answered = true;
			head({ status: xhr.status, statusText: xhr.statusText, headers: xhr.getAllResponseHeaders(), url: String(xhr.responseURL) }, received);
		}
		if (xhr.readyState === 4) end(true);
		else data();
	};
	xhr.open(method, url);
	xhr.responseType = 'arraybuffer';
	for (const [name, value] of headers) xhr.setRequestHeader(name, value);
	// send(undefined) would send the word "undefined".
	if (body === undefined) xhr.send();
	else xhr.send(body);
	return () => xhr.abort();
}

// Runs in the worker, so only what Qt's engine has. Buffers can't cross.
const WORKER = `WorkerScript.onMessage = function (request) {
	const xhr = new XMLHttpRequest();
	let sent = 0, answered = false;
	xhr.onreadystatechange = function () {
		const state = xhr.readyState;
		if (state < 3) return;
		if (xhr.status === 0) {
			if (state === 4) WorkerScript.sendMessage({ end: true, ok: false });
			return;
		}
		const message = { data: '', end: state === 4, ok: true };
		if (!answered) {
			answered = true;
			message.head = { status: xhr.status, statusText: xhr.statusText, headers: xhr.getAllResponseHeaders(), url: String(xhr.responseURL) };
		}
		let all = null;
		try { all = xhr.response; } catch (nothing) {}
		const bytes = new Uint8Array(all || 0);
		for (let i = sent; i < bytes.length; i++) message.data += String.fromCharCode(bytes[i]);
		sent = Math.max(sent, bytes.length);
		WorkerScript.sendMessage(message);
	};
	xhr.open(request.method, request.url);
	xhr.responseType = 'arraybuffer';
	for (const pair of request.headers) xhr.setRequestHeader(pair[0], pair[1]);
	if (request.bytes !== undefined) {
		const bytes = new Uint8Array(request.bytes.length);
		for (let i = 0; i < bytes.length; i++) bytes[i] = request.bytes.charCodeAt(i);
		xhr.send(bytes.buffer);
	} else if (request.text !== undefined) xhr.send(request.text);
	else xhr.send();
};`;

/**
 * In a QML worker of its own, for event streams. Destroying the worker closes
 * the connection at once, so the server knows. The worker shares no cookies or
 * connections with the app.
 */
export function viaWorker({ method, url, headers, body }, { head, data, end }) {
	const worker = Qt.createQmlObject('import QtQml.WorkerScript\nWorkerScript {}', holder(), 'svelte-qml:fetch');
	let parts = [];
	let open = true;
	const stop = () => {
		if (!open) return;
		open = false;
		worker.destroy();
	};
	const take = () => {
		const bytes = fromBinaryString(parts.join(''));
		parts = [];
		return bytes;
	};
	worker.message.connect((message) => {
		if (!open) return;
		if (message.end) stop();
		if (message.data) parts.push(message.data);
		if (message.head) head(message.head, { take });
		if (message.end) end(message.ok);
		else if (message.data) data();
	});
	worker.source = `data:text/javascript,${encodeURIComponent(WORKER)}`;
	const request = { method, url, headers };
	if (typeof body === 'string') request.text = body;
	else if (body !== undefined) request.bytes = toBinaryString(body);
	worker.sendMessage(request);
	return stop;
}
