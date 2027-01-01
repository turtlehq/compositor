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
	let streamStop = new AbortController();
	let gen = 0;
	let emit = () => {};
	let token = '';
	let chatId = '';
	let list = [];
	let status = 'connecting';

	/** The server's answer, or null after telling the chat what went wrong. */
	async function request(method, path, body, { silent = false } = {}) {
		let error = UNREACHABLE;
		try {
			const headers = {};
			if (body !== undefined) headers['Content-Type'] = 'application/json';
			if (token) headers.Authorization = `Bearer ${token}`;
			const init = { method, headers, signal };
			if (body !== undefined) init.body = JSON.stringify(body);
			const response = await fetch(url + path, init);
			const data = await response.json().catch(() => null);
			if (response.ok) return data ?? {};
			error = data?.error ?? error;
		} catch {}
		if (!silent && !signal.aborted) emit({ type: 'status', status: chatId ? status : 'error', error });
		return null;
	}

	async function refreshList() {
		if (!token || signal.aborted) return;
		const data = await request('GET', '/api/chats', undefined, { silent: true });
		if (signal.aborted || !Array.isArray(data?.chats)) return;
		list = data.chats;
		emit({ type: 'chats', chats: list, activeId: chatId });
	}

	/** One stream, until it ends, breaks or has grown too long. */
	async function follow(id, myGen) {
		const full = new AbortController();
		let read = 0;
		try {
			const response = await fetch(`${url}/api/chats/${id}/events`, {
				headers: { Accept: 'text/event-stream', Authorization: `Bearer ${token}` },
				signal: AbortSignal.any([signal, streamStop.signal, full.signal])
			});
			if (!response.ok) return false;
			await readEvents(response, ({ data }) => {
				if (signal.aborted || myGen !== gen) return;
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

	async function followLoop(id) {
		const myGen = ++gen;
		streamStop.abort();
		streamStop = new AbortController();
		while (!signal.aborted && myGen === gen) {
			const full = await follow(id, myGen);
			if (!full && !signal.aborted && myGen === gen) await new Promise((go) => setTimeout(go, RETRY_MS));
		}
	}

	async function openChat(id) {
		if (!token || !id || signal.aborted) return;
		chatId = id;
		status = 'connecting';
		emit({ type: 'chats', chats: list, activeId: chatId });
		emit({ type: 'snapshot', messages: [], status: 'connecting', error: null });
		followLoop(id);
		refreshList();
	}

	async function createChat() {
		if (!token || signal.aborted) return;
		streamStop.abort();
		const made = await request('POST', '/api/chats', {});
		if (!made?.chat?.id || signal.aborted) return;
		chatId = made.chat.id;
		emit({ type: 'snapshot', messages: [], status: 'connecting', error: null });
		followLoop(chatId);
		refreshList();
	}

	return {
		async start(fn) {
			emit = fn;
			emit({ type: 'status', status, error: null });
			const auth = await request('POST', '/api/auth/redeem', { code });
			if (!auth) return;
			token = auth.token;
			const made = await request('POST', '/api/chats', {});
			if (!made?.chat?.id) return;
			chatId = made.chat.id;
			refreshList();
			await followLoop(chatId);
		},
		async send(text) {
			const ok = await request('POST', `/api/chats/${chatId}/messages`, { text, canAsk: true });
			if (ok) refreshList();
		},
		answer(id, answers) {
			request('POST', `/api/chats/${chatId}/answers`, answers ? { id, answers } : { id, skip: true });
		},
		cancel() {
			request('POST', `/api/chats/${chatId}/cancel`, {});
		},
		open: openChat,
		create: createChat,
		async remove(id) {
			if (!token || !id || signal.aborted) return;
			const ok = await request('DELETE', `/api/chats/${id}`, undefined, { silent: true });
			if (!ok || signal.aborted) return;
			list = list.filter((c) => c.id !== id);
			if (id === chatId) {
				if (list.length > 0) await openChat(list[0].id);
				else await createChat();
			} else {
				emit({ type: 'chats', chats: list, activeId: chatId });
			}
			refreshList();
		},
		stop() {
			gen++;
			streamStop.abort();
			stopping.abort();
		}
	};
}
