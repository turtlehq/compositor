// AbortController and AbortSignal for Qt, whose engine has neither.

function named(name, message) {
	const error = new Error(message);
	error.name = name;
	return error;
}

// Only fetch and the statics below make signals, as in a browser.
const listeners = Symbol('listeners');

function trigger(signal, reason) {
	if (signal.aborted) return;
	signal.aborted = true;
	signal.reason = reason === undefined ? named('AbortError', 'This operation was aborted') : reason;
	const event = { type: 'abort', target: signal, currentTarget: signal };
	const calls = signal[listeners];
	signal[listeners] = [];
	if (typeof signal.onabort === 'function') calls.unshift({ fn: signal.onabort });
	for (const { fn } of calls) {
		try {
			if (typeof fn === 'function') fn.call(signal, event);
			else fn.handleEvent(event);
		} catch (error) {
			// One listener's mistake must not leave the others' requests open.
			console.error(`svelte-qml: ${error}`);
		}
	}
}

export class AbortSignal {
	constructor() {
		this.aborted = false;
		this.reason = undefined;
		this.onabort = null;
		this[listeners] = [];
	}

	throwIfAborted() {
		if (this.aborted) throw this.reason;
	}

	addEventListener(type, fn) {
		if (type !== 'abort' || !fn || this.aborted) return;
		if (!this[listeners].some((entry) => entry.fn === fn)) this[listeners].push({ fn });
	}

	removeEventListener(type, fn) {
		if (type === 'abort') this[listeners] = this[listeners].filter((entry) => entry.fn !== fn);
	}

	static abort(reason) {
		const signal = new AbortSignal();
		trigger(signal, reason);
		return signal;
	}

	static timeout(ms) {
		const signal = new AbortSignal();
		setTimeout(() => trigger(signal, named('TimeoutError', 'The operation was aborted due to timeout')), ms);
		return signal;
	}

	static any(signals) {
		const any = new AbortSignal();
		const all = [...signals];
		const done = all.find((signal) => signal.aborted);
		if (done) {
			trigger(any, done.reason);
			return any;
		}
		const stop = (event) => {
			for (const signal of all) signal.removeEventListener('abort', stop);
			trigger(any, event.target.reason);
		};
		for (const signal of all) signal.addEventListener('abort', stop);
		return any;
	}
}

export class AbortController {
	constructor() {
		this.signal = new AbortSignal();
	}

	abort(reason) {
		trigger(this.signal, reason);
	}
}
