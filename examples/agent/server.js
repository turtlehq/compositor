// A transport for a running turtle-agent server. Same shape as scripted.js.
//
// The server only answers on its own machine, so a phone reaches it through
// `adb reverse`. `code` is its one-time pairing code, traded for the token,
// which is kept in memory only.
import { readEvents } from '../../src/net/events.js';

// Qt keeps all of a stream for as long as it is open, so start a new one now and
// then. The server opens each stream with a full snapshot.
const MAX_STREAM_CHARS = 400000;
const RETRY_MS = 1500;
const UNREACHABLE = 'Can’t reach the agent. Check that it is running.';

export function serverTransport({ url, code, maxStreamChars = MAX_STREAM_CHARS }) {
	const stopping = new AbortController();
	const { signal } = stopping;
	let emit = () => {};
	let token = '';
	let chatId = '';
	let status = 'connecting';

	/** The server's answer, or null after telling the chat what went wrong. */
	async function post(path, body) {
		let error = UNREACHABLE;
		try {
			const headers = { 'Content-Type': 'application/json' };
			if (token) headers.Authorization = `Bearer ${token}`;
			const response = await fetch(url + path, { method: 'POST', headers, body: JSON.stringify(body), signal });
			const data = await response.json().catch(() => null);
			if (response.ok) return data ?? {};
			error = data?.error ?? error;
		} catch {}
		if (!signal.aborted) emit({ type: 'status', status: chatId ? status : 'error', error });
		return null;
	}

	/** One stream, until it ends, breaks or has grown too long. */
	async function follow() {
		const full = new AbortController();
		let read = 0;
		try {
			const response = await fetch(`${url}/api/chats/${chatId}/events`, {
				headers: { Accept: 'text/event-stream', Authorization: `Bearer ${token}` },
				signal: AbortSignal.any([signal, full.signal])
			});
			if (!response.ok) return;
			await readEvents(response, ({ data }) => {
				if (signal.aborted) return;
				const event = JSON.parse(data);
				// Not the snapshot: a long chat's would be over the limit every time.
				if (event.type !== 'snapshot') read += data.length;
				if (event.status) status = event.status;
				emit(event);
				if (read > maxStreamChars && status === 'ready') full.abort();
			});
		} catch {}
		return full.signal.aborted;
	}

	return {
		async start(fn) {
			emit = fn;
			emit({ type: 'status', status, error: null });
			const auth = await post('/api/auth/redeem', { code });
			if (!auth) return;
			token = auth.token;
			const made = await post('/api/chats', {});
			if (!made) return;
			chatId = made.chat.id;
			while (!signal.aborted) {
				const full = await follow();
				if (!full && !signal.aborted) await new Promise((go) => setTimeout(go, RETRY_MS));
			}
		},
		send(text) {
			post(`/api/chats/${chatId}/messages`, { text, canAsk: true });
		},
		answer(id, answers) {
			post(`/api/chats/${chatId}/answers`, answers ? { id, answers } : { id, skip: true });
		},
		cancel() {
			post(`/api/chats/${chatId}/cancel`, {});
		},
		stop() {
			stopping.abort();
		}
	};
}
