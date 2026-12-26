// A transport for a running turtle-agent server. Same shape as scripted.js.
//
// The server only answers on its own machine, so a phone reaches it through
// `adb reverse`. `code` is its one-time pairing code, traded for the token,
// which is kept in memory only.

// QML's XMLHttpRequest keeps the whole stream as one growing string, so start a
// new one now and then. The server opens each stream with a full snapshot.
const MAX_STREAM_CHARS = 400000;
const RETRY_MS = 1500;

export function serverTransport({ url, code }) {
	let emit = () => {};
	let token = '';
	let chatId = '';
	let stream = null;
	let retry = null;
	let stopped = false;
	let status = 'connecting';

	function request(method, path, body, done) {
		const xhr = new XMLHttpRequest();
		xhr.onreadystatechange = () => {
			if (xhr.readyState !== 4 || stopped) return;
			let data = null;
			try {
				data = JSON.parse(xhr.responseText);
			} catch {}
			if (xhr.status >= 200 && xhr.status < 300) done?.(data);
			else fail(data?.error ?? 'Can’t reach the agent. Check that it is running.');
		};
		xhr.open(method, url + path);
		if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
		xhr.setRequestHeader('Content-Type', 'application/json');
		xhr.send(body ? JSON.stringify(body) : undefined);
	}

	function fail(error) {
		emit({ type: 'status', status: chatId ? status : 'error', error });
	}

	function listen() {
		const xhr = new XMLHttpRequest();
		stream = xhr;
		let read = 0;
		xhr.onreadystatechange = () => {
			if (stream !== xhr || xhr.readyState < 3) return;
			const text = xhr.responseText;
			// Only whole events; the rest arrives with the next chunk.
			let end;
			while ((end = text.indexOf('\n\n', read)) >= 0) {
				const line = text.slice(read, end);
				read = end + 2;
				if (!line.startsWith('data: ')) continue;
				const event = JSON.parse(line.slice(6));
				if (event.status) status = event.status;
				emit(event);
			}
			if (xhr.readyState === 4) again(RETRY_MS);
			else if (read > MAX_STREAM_CHARS && status === 'ready') again(0);
		};
		xhr.open('GET', `${url}/api/chats/${chatId}/events`);
		xhr.setRequestHeader('Authorization', `Bearer ${token}`);
		xhr.send();
	}

	function again(ms) {
		const old = stream;
		stream = null;
		old?.abort();
		if (!stopped) retry = setTimeout(listen, ms);
	}

	return {
		start(fn) {
			emit = fn;
			emit({ type: 'status', status, error: null });
			request('POST', '/api/auth/redeem', { code }, (auth) => {
				token = auth.token;
				request('POST', '/api/chats', {}, ({ chat }) => {
					chatId = chat.id;
					listen();
				});
			});
		},
		send(text) {
			request('POST', `/api/chats/${chatId}/messages`, { text, canAsk: true });
		},
		answer(id, answers) {
			request('POST', `/api/chats/${chatId}/answers`, answers ? { id, answers } : { id, skip: true });
		},
		stop() {
			stopped = true;
			clearTimeout(retry);
			const old = stream;
			stream = null;
			old?.abort();
		}
	};
}
