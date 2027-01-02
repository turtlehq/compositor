// Client for the trace replay server. Same transport code in Qt and the browser.
import { readEvents } from '../../src/net/events.js';

export function createTraceTransport({ server, scenario = 'pass', onEvent, onError, onClose } = {}) {
	const base = String(server ?? '').replace(/\/+$/, '');
	const stopController = new AbortController();
	let runId = '';
	let closed = false;
	let finished = false;
	let reading = null;

	async function post(path, body) {
		const response = await fetch(`${base}${path}`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
			body: JSON.stringify(body ?? {}),
			signal: stopController.signal
		});
		const data = await response.json().catch(() => null);
		if (!response.ok) throw new Error(data?.error ?? `Trace server returned ${response.status}`);
		return data ?? {};
	}

	async function connect() {
		if (!base) throw new Error('No trace server URL');
		const started = await post('/api/trace/runs', { scenario });
		runId = String(started.id ?? '');
		if (!runId) throw new Error('Trace server did not return a run id');
		const response = await fetch(`${base}/api/trace/runs/${encodeURIComponent(runId)}/events`, {
			headers: { Accept: 'text/event-stream' },
			signal: stopController.signal
		});
		if (!response.ok) throw new Error(`Trace stream returned ${response.status}`);
		reading = readEvents(response, ({ data }) => {
			if (closed) return;
			let event;
			try {
				event = JSON.parse(data);
			} catch {
				return;
			}
			onEvent?.(event);
			if (event.type === 'run-finished') {
				finished = true;
				onClose?.();
			}
		})
			.then(() => {
				if (!closed && !finished) onError?.(new Error('Trace stream ended before the run finished'));
			})
			.catch((error) => {
				if (!closed && !stopController.signal.aborted) onError?.(error);
			});
		return runId;
	}

	async function act(name) {
		if (!runId) return false;
		await post(`/api/trace/runs/${encodeURIComponent(runId)}/${name}`, {});
		return true;
	}

	return {
		get runId() {
			return runId;
		},
		connect,
		approve: () => act('approve'),
		decline: () => act('decline'),
		cancel: () => act('cancel'),
		stop() {
			if (closed) return;
			closed = true;
			stopController.abort();
		},
		wait() {
			return reading ?? Promise.resolve();
		}
	};
}
