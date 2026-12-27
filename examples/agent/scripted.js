// A transport that plays a conversation written in code, with no model or key.
//
//   const story = script()
//     .on('Get me home', (a) => a.think('...').tool('trains', {...}, 900, '...').say('...'))
//
// Everything is queued with a due time and released by one timer, because each
// timer in Qt is an object of its own.
import { seedChats } from './history.js';

const TICK_MS = 16;

class Turn {
	steps = [];
	think(text) { this.steps.push({ do: 'stream', part: 'reasoning', text }); return this; }
	say(text) { this.steps.push({ do: 'stream', part: 'text', text }); return this; }
	wait(ms) { this.steps.push({ do: 'wait', ms }); return this; }
	tool(toolName, args, ms, result) { this.steps.push({ do: 'tool', toolName, args, ms, result }); return this; }
	ask(question, branches) { this.steps.push({ do: 'ask', question, branches }); return this; }
}

export function script() {
	const turns = new Map();
	return {
		turns,
		fallback: new Turn(),
		on(text, build) { turns.set(text, build(new Turn())); return this; },
		otherwise(build) { this.fallback = build(new Turn()); return this; }
	};
}

export function scriptedTransport(story, { tokensPerSecond = 45, initialChats = seedChats() } = {}) {
	const msPerToken = 1000 / tokensPerSecond;
	const copy = (value) => JSON.parse(JSON.stringify(value));
	let emit = () => {};
	let queue = [];
	let clock = 0;
	let timer = null;
	let ids = 0;
	let reply = null;
	let asked = null;

	let chats = [
		{ id: 'new', title: 'New chat', updatedAt: Date.now(), messages: [] },
		...copy(initialChats)
	];
	let activeId = 'new';

	const currentChat = () => chats.find((c) => c.id === activeId);
	const summaries = () =>
		chats
			.slice()
			.sort((a, b) => b.updatedAt - a.updatedAt)
			.map((c) => ({
				id: c.id,
				title: c.title,
				updatedAt: c.updatedAt,
				messageCount: c.messages.length,
				status: c.id === activeId && timer ? 'streaming' : 'ready'
			}));
	const emitChats = () => emit({ type: 'chats', chats: summaries(), activeId });
	const saveMessage = (msg) => {
		const chat = currentChat();
		if (!chat) return;
		const snap = copy(msg);
		const at = chat.messages.findIndex((m) => m.id === msg.id);
		if (at < 0) chat.messages.push(snap);
		else chat.messages[at] = snap;
	};
	const at = (ms, fn) => queue.push({ due: ms, fn });

	function tick() {
		const now = Date.now();
		while (queue.length && queue[0].due <= now) queue.shift().fn();
		if (queue.length) return;
		clearInterval(timer);
		timer = null;
	}

	function play(steps, from) {
		clock = from;
		for (const step of steps) {
			if (step.do === 'wait') clock += step.ms;
			else if (step.do === 'stream') {
				const { part } = step;
				at(clock, () => {
					reply.parts.push({ type: part, text: '' });
					saveMessage(reply);
				});
				for (const text of step.text.match(/\s*\S{1,5}/g) ?? []) {
					clock += msPerToken;
					at(clock, () => {
						reply.parts[reply.parts.length - 1].text += text;
						saveMessage(reply);
						emit({ type: 'delta', messageId: reply.id, part, text });
					});
				}
				clock += 250;
			} else if (step.do === 'tool') {
				const id = `call-${++ids}`;
				const { toolName, args, result } = step;
				at(clock, () => {
					reply.parts.push({ type: 'tool-call', id, toolName, args });
					saveMessage(reply);
					emit({ type: 'message', message: copy(reply) });
				});
				clock += step.ms;
				at(clock, () => {
					reply.parts.push({ type: 'tool-result', id, toolName, args, result });
					saveMessage(reply);
					emit({ type: 'message', message: copy(reply) });
				});
				clock += 200;
			} else if (step.do === 'ask') {
				at(clock, () => {
					const part = { type: 'questionnaire', id: `ask-${++ids}`, items: [step.question], status: 'pending' };
					reply.parts.push(part);
					asked = { part, branches: step.branches };
					saveMessage(reply);
					emit({ type: 'message', message: copy(reply) });
					emit({ type: 'status', status: 'awaiting-input', error: null });
				});
				break; // the rest depends on the answer
			}
			if (step === steps[steps.length - 1]) at(clock, () => emit({ type: 'status', status: 'ready', error: null }));
		}
		timer ??= setInterval(tick, TICK_MS);
	}

	function halt() {
		queue = [];
		asked = null;
		reply = null;
		clearInterval(timer);
		timer = null;
	}

	function openChat(id) {
		const target = chats.find((c) => c.id === id);
		if (!target) return;
		halt();
		activeId = id;
		emitChats();
		emit({ type: 'snapshot', messages: copy(target.messages), status: 'ready', error: null });
	}

	function createChat() {
		halt();
		const empty = chats.find((c) => c.title === 'New chat' && c.messages.length === 0);
		if (empty) {
			empty.updatedAt = Date.now();
			activeId = empty.id;
		} else {
			const id = `chat-${++ids}`;
			chats = [{ id, title: 'New chat', updatedAt: Date.now(), messages: [] }, ...chats];
			activeId = id;
		}
		emitChats();
		emit({ type: 'snapshot', messages: [], status: 'ready', error: null });
	}

	return {
		start(fn) {
			emit = fn;
			emitChats();
			const chat = currentChat();
			emit({ type: 'snapshot', messages: copy(chat?.messages ?? []), status: 'ready', error: null });
		},
		send(text) {
			const chat = currentChat();
			if (chat) {
				if (chat.title === 'New chat') chat.title = text.slice(0, 48);
				chat.updatedAt = Date.now();
			}
			const userMsg = { id: `m${++ids}`, role: 'user', parts: [{ type: 'text', text }] };
			saveMessage(userMsg);
			emit({ type: 'message', message: copy(userMsg) });
			reply = { id: `m${++ids}`, role: 'assistant', parts: [] };
			saveMessage(reply);
			emit({ type: 'message', message: copy(reply) });
			emitChats();
			emit({ type: 'status', status: 'streaming', error: null });
			play((story.turns.get(text) ?? story.fallback).steps, Date.now() + 500);
		},
		answer(id, answers) {
			if (asked?.part.id !== id) return;
			const { part, branches } = asked;
			asked = null;
			part.status = 'answered';
			part.answers = answers;
			saveMessage(reply);
			emit({ type: 'message', message: copy(reply) });
			emit({ type: 'status', status: 'streaming', error: null });
			play(branches[answers.approval].steps, Date.now() + 300);
		},
		cancel() {
			const pending = asked;
			const currentReply = reply;
			halt();
			if (pending && currentReply) {
				pending.part.status = 'skipped';
				saveMessage(currentReply);
				emit({ type: 'message', message: copy(currentReply) });
			}
			emit({ type: 'status', status: 'ready', error: null });
		},
		open: openChat,
		create: createChat,
		remove(id) {
			chats = chats.filter((c) => c.id !== id);
			if (id === activeId) {
				if (chats.length > 0) openChat(summaries()[0].id);
				else createChat();
			} else {
				emitChats();
			}
		},
		stop: halt
	};
}

export const turn = () => new Turn();
