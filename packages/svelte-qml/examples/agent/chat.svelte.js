// A chat client for the event types turtle-agent's server sends (`snapshot`,
// `message`, `delta`, `status`, `chats`). It knows nothing about where events come from:
// a transport is `{ start(emit), send(text), answer(id, answers), cancel(), stop(), open?, create?, remove? }`.
// `cancel` ends the reply being written; `stop` ends the transport.

const FLUSH_MS = 33;

// Qt's engine has no `.at()` or `.findLast()`.
const last = (list) => list[list.length - 1];

export class Chat {
	chats = $state([]);
	activeId = $state('');
	messages = $state([]);
	status = $state('connecting');
	error = $state(null);
	#transport;
	#pending = [];
	#timer = null;

	constructor(transport) {
		this.#transport = transport;
	}

	start() {
		this.#transport.start((event) => this.#receive(event));
		return () => {
			this.#clearPending();
			this.#transport.stop();
		};
	}

	#clearPending() {
		clearTimeout(this.#timer);
		this.#timer = null;
		this.#pending = [];
	}

	open(id) {
		this.#clearPending();
		this.#transport?.open?.(id);
	}

	create() {
		this.#clearPending();
		this.#transport?.create?.();
	}

	remove(id) {
		if (id === this.activeId) this.#clearPending();
		this.#transport?.remove?.(id);
	}

	send(text) {
		const waiting = this.status === 'ready' || this.status === 'error';
		if (!text.trim() || !waiting) return false;
		this.#transport.send(text.trim());
		return true;
	}

	/** `answers` maps each question's name to a value; null declines. */
	answer(id, answers) {
		this.#transport.answer(id, answers);
	}

	/** Whether a reply is being written, or waits for an answer. */
	get busy() {
		return this.status === 'streaming' || this.status === 'awaiting-input';
	}

	/** Stops the reply being written. What has arrived stays. */
	cancel() {
		if (this.busy) this.#transport.cancel();
	}

	/** The question the agent is waiting on, if any. */
	get question() {
		if (this.status !== 'awaiting-input') return null;
		for (let i = this.messages.length - 1; i >= 0; i--) {
			const part = this.messages[i].parts.find((p) => p.type === 'questionnaire' && p.status === 'pending');
			if (part) return part;
		}
		return null;
	}

	#receive(event) {
		// Tokens can arrive far faster than the screen redraws, so batch them.
		if (event.type === 'delta') {
			this.#pending.push(event);
			this.#timer ??= setTimeout(() => this.#flush(), FLUSH_MS);
			return;
		}
		this.#flush();
		if (event.type === 'chats') {
			this.chats = event.chats;
			if (event.activeId != null) this.activeId = event.activeId;
		} else if (event.type === 'snapshot') {
			this.messages = event.messages;
			this.status = event.status;
			this.error = event.error;
		} else if (event.type === 'message') {
			const at = this.messages.findIndex((m) => m.id === event.message.id);
			if (at < 0) this.messages = [...this.messages, event.message];
			else this.messages[at].parts = event.message.parts;
		} else if (event.type === 'status') {
			this.status = event.status;
			this.error = event.error;
		}
	}

	#flush() {
		clearTimeout(this.#timer);
		this.#timer = null;
		const joined = new Map();
		for (const d of this.#pending) {
			const key = `${d.messageId} ${d.part}`;
			const seen = joined.get(key);
			if (seen) seen.text += d.text;
			else joined.set(key, { ...d });
		}
		this.#pending = [];
		for (const d of joined.values()) {
			const message = this.messages.find((m) => m.id === d.messageId);
			if (!message) continue;
			const tail = last(message.parts);
			if (tail?.type === d.part) tail.text += d.text;
			else message.parts = [...message.parts, { type: d.part, text: d.text }];
		}
	}
}
