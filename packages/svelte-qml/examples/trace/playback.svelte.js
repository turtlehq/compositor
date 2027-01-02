import { createRunNode, createTraceStore } from '../../src/ui/trace/index.js';
import { createTraceTransport } from './transport.js';
import {
	APPROVAL_PREVIEW,
	INITIAL,
	cancelledEnvelope,
	declinedEnvelope,
	planFor
} from './scenarios.js';

export class TracePlayback {
	scenario = $state('pass');
	mode = $state('connecting');
	note = $state('');
	busy = $state(false);
	awaiting = $state(false);
	running = $state(false);
	node = $state(createRunNode(INITIAL));

	#server = '';
	#token = 0;
	#store = createTraceStore(INITIAL);
	#transport = null;
	#queue = [];
	#index = 0;
	#timer = null;

	constructor(options = {}) {
		this.#server = options.server ?? '';
	}

	begin() {
		return this.reset('pass');
	}

	async reset(scenario = this.scenario) {
		const token = ++this.#token;
		this.#teardown();
		this.scenario = scenario;
		this.mode = this.#server ? 'connecting' : 'script';
		this.note = '';
		this.busy = false;
		this.awaiting = false;
		this.running = false;
		this.#store = createTraceStore(INITIAL);
		this.node = this.#store.node;
		if (!this.#server) {
			this.#startScript();
			return;
		}
		const transport = createTraceTransport({
			server: this.#server,
			scenario,
			onEvent: (event) => {
				if (token === this.#token) this.#apply(event);
			},
			onError: (error) => {
				if (token !== this.#token) return;
				this.mode = 'error';
				this.note = `Stream interrupted: ${error?.message ?? error}`;
				this.running = false;
				this.awaiting = false;
			}
		});
		try {
			await transport.connect();
			if (token !== this.#token) {
				transport.stop();
				return;
			}
			this.#transport = transport;
			this.mode = 'stream';
		} catch {
			if (token !== this.#token) return;
			transport.stop();
			this.note = 'Replay server unavailable, using scripted playback.';
			this.mode = 'script';
			this.#startScript();
		}
	}

	async approve() {
		if (!this.awaiting || this.busy) return;
		const token = this.#token;
		if (this.mode === 'stream' && this.#transport) {
			this.busy = true;
			try {
				await this.#transport.approve();
				if (token !== this.#token) return;
				this.awaiting = false;
				this.running = true;
				this.note = '';
			} catch (error) {
				if (token === this.#token) this.note = `Approve failed: ${error?.message ?? error}`;
			} finally {
				if (token === this.#token) this.busy = false;
			}
			return;
		}
		this.awaiting = false;
		this.running = true;
		this.#queue = planFor(this.scenario);
		this.#index = 0;
		this.#next();
	}

	async decline() {
		if (!this.awaiting || this.busy) return;
		const token = this.#token;
		if (this.mode === 'stream' && this.#transport) {
			this.busy = true;
			try {
				await this.#transport.decline();
				if (token !== this.#token) return;
				this.awaiting = false;
				this.running = false;
			} catch (error) {
				if (token === this.#token) this.note = `Decline failed: ${error?.message ?? error}`;
			} finally {
				if (token === this.#token) this.busy = false;
			}
			return;
		}
		this.awaiting = false;
		this.running = false;
		this.#apply({ type: 'approval-declined', reason: 'declined' });
		this.#apply({ type: 'run-finished', envelope: declinedEnvelope() });
	}

	async cancel() {
		if (!this.running || this.busy) return;
		const token = this.#token;
		if (this.mode === 'stream' && this.#transport) {
			this.busy = true;
			try {
				await this.#transport.cancel();
				if (token !== this.#token) return;
				this.running = false;
			} catch (error) {
				if (token === this.#token) this.note = `Cancel failed: ${error?.message ?? error}`;
			} finally {
				if (token === this.#token) this.busy = false;
			}
			return;
		}
		this.#stopScript();
		this.running = false;
		this.#apply({ type: 'run-cancelled', reason: 'cancel' });
		this.#apply({ type: 'run-finished', envelope: cancelledEnvelope() });
	}

	stop() {
		this.#token += 1;
		this.#teardown();
	}

	#startScript() {
		this.#apply({ type: 'approval-needed', preview: APPROVAL_PREVIEW });
	}

	#apply(event) {
		this.node = this.#store.push(event);
		if (event.type === 'approval-needed') {
			this.awaiting = true;
			this.running = false;
		} else if (event.type === 'run-started') {
			this.awaiting = false;
			this.running = true;
		} else if (event.type === 'run-finished' || event.type === 'approval-declined' || event.type === 'run-cancelled') {
			if (event.type !== 'run-cancelled') this.awaiting = false;
			this.running = false;
		}
	}

	#next() {
		if (!this.running) return;
		const item = this.#queue[this.#index];
		if (!item) {
			this.running = false;
			this.#queue = [];
			return;
		}
		this.#timer = setTimeout(() => {
			this.#timer = null;
			if (!this.running) return;
			this.#index += 1;
			this.#apply(item.event);
			this.#next();
		}, item.delay);
	}

	#stopScript() {
		if (this.#timer != null) clearTimeout(this.#timer);
		this.#timer = null;
		this.#queue = [];
		this.#index = 0;
	}

	#teardown() {
		if (this.#transport) {
			this.#transport.stop();
			this.#transport = null;
		}
		this.#stopScript();
	}
}
