// A transport that plays a conversation written in code, with no model or key.
//
//   const story = script()
//     .on('Get me home', (a) => a.think('...').tool('trains', {...}, 900, '...').say('...'))
//
// Everything is queued with a due time and released by one timer, because each
// timer in Qt is an object of its own.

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

export function scriptedTransport(story, { tokensPerSecond = 45 } = {}) {
	const msPerToken = 1000 / tokensPerSecond;
	let emit = () => {};
	let queue = [];
	let clock = 0;
	let timer = null;
	let ids = 0;
	let reply = null;
	let asked = null;

	const copy = (message) => JSON.parse(JSON.stringify(message));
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
				at(clock, () => reply.parts.push({ type: part, text: '' }));
				for (const text of step.text.match(/\s*\S{1,5}/g) ?? []) {
					clock += msPerToken;
					at(clock, () => {
						reply.parts[reply.parts.length - 1].text += text;
						emit({ type: 'delta', messageId: reply.id, part, text });
					});
				}
				clock += 250;
			} else if (step.do === 'tool') {
				const id = `call-${++ids}`;
				const { toolName, args, result } = step;
				at(clock, () => {
					reply.parts.push({ type: 'tool-call', id, toolName, args });
					emit({ type: 'message', message: copy(reply) });
				});
				clock += step.ms;
				at(clock, () => {
					reply.parts.push({ type: 'tool-result', id, toolName, args, result });
					emit({ type: 'message', message: copy(reply) });
				});
				clock += 200;
			} else if (step.do === 'ask') {
				at(clock, () => {
					const part = { type: 'questionnaire', id: `ask-${++ids}`, items: [step.question], status: 'pending' };
					reply.parts.push(part);
					asked = { part, branches: step.branches };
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
		clearInterval(timer);
		timer = null;
	}

	return {
		start(fn) {
			emit = fn;
			emit({ type: 'snapshot', messages: [], status: 'ready', error: null });
		},
		send(text) {
			emit({ type: 'message', message: { id: `m${++ids}`, role: 'user', parts: [{ type: 'text', text }] } });
			reply = { id: `m${++ids}`, role: 'assistant', parts: [] };
			emit({ type: 'message', message: copy(reply) });
			emit({ type: 'status', status: 'streaming', error: null });
			play((story.turns.get(text) ?? story.fallback).steps, Date.now() + 500);
		},
		answer(id, answers) {
			if (asked?.part.id !== id) return;
			const { part, branches } = asked;
			asked = null;
			part.status = 'answered';
			part.answers = answers;
			emit({ type: 'message', message: copy(reply) });
			emit({ type: 'status', status: 'streaming', error: null });
			play(branches[answers.approval].steps, Date.now() + 300);
		},
		cancel() {
			halt();
			if (asked) {
				asked.part.status = 'skipped';
				asked = null;
				emit({ type: 'message', message: copy(reply) });
			}
			emit({ type: 'status', status: 'ready', error: null });
		},
		stop: halt
	};
}

export const turn = () => new Turn();
