// Trace state model: status metadata, small formatters, and a pure fold over
// turtle-agent's `LaneRunEvent` stream into nested run nodes.
//
// Runs on both Qt (QV4) and the browser: no `.at()`, `.findLast()`,
// `.flatMap()`, `.toSorted()`, or `structuredClone`.

export const TRACE_STATUS = {
	pending: { label: 'Pending', icon: 'circle', mark: 'text-muted-foreground', dot: 'bg-muted-foreground/50', border: 'border-border', surface: 'bg-muted/30' },
	running: { label: 'Running', icon: 'loader', mark: 'text-blue', dot: 'bg-blue', border: 'border-blue/40', surface: 'bg-blue/5' },
	success: { label: 'Done', icon: 'check', mark: 'text-green', dot: 'bg-green', border: 'border-green/40', surface: 'bg-green/5' },
	error: { label: 'Failed', icon: 'x', mark: 'text-destructive', dot: 'bg-destructive', border: 'border-destructive/40', surface: 'bg-destructive/5' },
	warning: { label: 'Warning', icon: 'alert-triangle', mark: 'text-yellow', dot: 'bg-yellow', border: 'border-yellow/40', surface: 'bg-yellow/5' },
	waiting: { label: 'Needs approval', icon: 'timer', mark: 'text-yellow', dot: 'bg-yellow', border: 'border-yellow/40', surface: 'bg-yellow/5' },
	cancelled: { label: 'Cancelled', icon: 'square', mark: 'text-muted-foreground', dot: 'bg-muted-foreground', border: 'border-border', surface: 'bg-muted/30' },
	rejected: { label: 'Rejected', icon: 'x', mark: 'text-destructive', dot: 'bg-destructive', border: 'border-destructive/40', surface: 'bg-destructive/5' }
};

const STATUS_ALIASES = {
	streaming: 'running',
	'streaming-output': 'running',
	'in-progress': 'running',
	working: 'running',
	active: 'running',
	ok: 'success',
	passed: 'success',
	pass: 'success',
	complete: 'success',
	completed: 'success',
	done: 'success',
	approved: 'success',
	ready: 'success',
	'ready-for-review': 'success',
	failure: 'error',
	failed: 'error',
	blocked: 'error',
	'verify-failed': 'error',
	'worker-failed': 'error',
	'bind-failed': 'error',
	warn: 'warning',
	'policy-violation': 'warning',
	approval: 'waiting',
	'approval-needed': 'waiting',
	'needs-approval': 'waiting',
	'awaiting-approval': 'waiting',
	'pending-approval': 'waiting',
	cancel: 'cancelled',
	canceled: 'cancelled',
	stopped: 'cancelled',
	stop: 'cancelled',
	timeout: 'cancelled',
	'timed-out': 'cancelled',
	'step-budget': 'cancelled',
	declined: 'rejected',
	'approval-declined': 'rejected',
	denied: 'rejected'
};

const cleanStatus = (value) => String(value ?? '').trim().toLowerCase().replace(/[_\s]+/g, '-');

/** Normalize any status spelling to one of the keys in TRACE_STATUS. */
export function normalizeStatus(value) {
	const raw = cleanStatus(value);
	if (!raw) return 'pending';
	if (TRACE_STATUS[raw]) return raw;
	return STATUS_ALIASES[raw] ?? 'pending';
}

/** The status metadata shared by marks, rows, and cards. */
export function statusInfo(value) {
	return TRACE_STATUS[normalizeStatus(value)];
}

/** Approval gates have three states regardless of the spelling passed in. */
export function approvalState(value) {
	const raw = cleanStatus(value);
	if (['granted', 'approved', 'approve', 'success', 'done', 'ok', 'passed'].includes(raw)) return 'granted';
	if (['declined', 'rejected', 'deny', 'denied', 'error', 'failed', 'approval-declined'].includes(raw)) return 'declined';
	return 'waiting';
}

export function statusLabel(value) {
	return statusInfo(value).label;
}

/** Map a LaneRunReason (and optional baton) to a trace status. */
export function statusForRunReason(reason, nextBaton = undefined) {
	switch (reason) {
		case 'passed':
			return 'success';
		case 'verify-failed':
		case 'worker-failed':
		case 'bind-failed':
			return 'error';
		case 'policy-violation':
			return 'warning';
		case 'cancelled':
		case 'timeout':
		case 'step-budget':
			return 'cancelled';
		case 'approval-declined':
			return 'rejected';
		default:
			break;
	}
	if (nextBaton === 'ready-for-review') return 'success';
	if (nextBaton === 'cancelled') return 'cancelled';
	if (nextBaton === 'rejected') return 'rejected';
	if (nextBaton === 'blocked') return 'error';
	return 'pending';
}

export function statusForEnvelope(envelope) {
	if (!envelope) return 'pending';
	return statusForRunReason(envelope.reason, envelope.nextBaton);
}

/** Short human title for a finished run envelope. */
export function resultTitle(envelope) {
	if (!envelope) return 'Result';
	switch (envelope.reason) {
		case 'passed':
			return 'Ready for review';
		case 'verify-failed':
			return 'Blocked: verification failed';
		case 'worker-failed':
			return 'Blocked: worker failed';
		case 'policy-violation':
			return 'Blocked: policy violation';
		case 'timeout':
			return 'Cancelled: timed out';
		case 'step-budget':
			return 'Cancelled: step budget exceeded';
		case 'approval-declined':
			return 'Rejected: approval declined';
		case 'bind-failed':
			return 'Rejected: could not bind lane';
		case 'cancelled':
			return 'Cancelled';
		default:
			break;
	}
	switch (envelope.nextBaton) {
		case 'ready-for-review':
			return 'Ready for review';
		case 'blocked':
			return 'Blocked';
		case 'rejected':
			return 'Rejected';
		case 'cancelled':
			return 'Cancelled';
		default:
			return 'Result';
	}
}

/** Copy and label for a run-cancelled reason (`cancel`, `timeout`, `step-budget`). */
export function cancellationInfo(reason) {
	switch (cleanStatus(reason)) {
		case 'timeout':
			return { key: 'timeout', title: 'Run timed out', message: 'The worker exceeded the run timeout.' };
		case 'step-budget':
			return { key: 'step-budget', title: 'Step budget exceeded', message: 'The worker used more steps than allowed.' };
		case 'cancel':
		case 'cancelled':
		case 'canceled':
		case 'aborted':
			return { key: 'cancel', title: 'Run cancelled', message: 'The worker stopped before it could finish.' };
		default:
			return {
				key: 'cancel',
				title: 'Run cancelled',
				message: reason ? String(reason) : 'The worker stopped before it could finish.'
			};
	}
}

/** 1234 -> 1.2k, 840 -> 840, 1200000 -> 1.2M */
export function formatCount(value) {
	const n = Number(value);
	if (!Number.isFinite(n)) return '0';
	const abs = Math.abs(n);
	if (abs < 1000) return String(Math.round(n));
	const units = [
		[1e9, 'B'],
		[1e6, 'M'],
		[1e3, 'k']
	];
	for (const [div, suffix] of units) {
		if (abs >= div) {
			const v = Math.round((n / div) * 10) / 10;
			return `${v}${suffix}`;
		}
	}
	return String(n);
}

/** 420 -> 420ms, 1400 -> 1.4s, 134000 -> 2m 14s. Empty for missing or negative values. */
export function formatDuration(ms) {
	if (ms == null || ms === '') return '';
	const n = Number(ms);
	if (!Number.isFinite(n) || n < 0) return '';
	if (n < 1000) return `${Math.round(n)}ms`;
	const seconds = n / 1000;
	if (seconds < 60) {
		const rounded = seconds < 10 ? Math.round(seconds * 10) / 10 : Math.round(seconds);
		return `${rounded}s`;
	}
	const whole = Math.round(seconds);
	const minutes = Math.floor(whole / 60);
	const rem = whole % 60;
	if (minutes < 60) return `${minutes}m ${String(rem).padStart(2, '0')}s`;
	const hours = Math.floor(minutes / 60);
	const remMin = minutes % 60;
	return `${hours}h ${remMin}m`;
}

export function formatSteps(steps) {
	if (steps == null || steps === '') return '';
	const n = Number(steps);
	if (!Number.isFinite(n) || n < 0) return '';
	const rounded = Math.round(n);
	return `${rounded} ${rounded === 1 ? 'step' : 'steps'}`;
}

/** Total token count from a number or a LaneTokens object. */
export function tokenTotal(tokens) {
	if (tokens == null) return null;
	if (typeof tokens === 'number') return Number.isFinite(tokens) ? tokens : null;
	if (typeof tokens === 'object') {
		if (tokens.total != null && Number.isFinite(Number(tokens.total))) return Number(tokens.total);
		const input = tokens.input == null ? 0 : Number(tokens.input);
		const output = tokens.output == null ? 0 : Number(tokens.output);
		if (tokens.input != null || tokens.output != null) {
			return (Number.isFinite(input) ? input : 0) + (Number.isFinite(output) ? output : 0);
		}
	}
	return null;
}

/** `1.2k tokens`, or with `{ detail: true }`: `1.2k in, 340 out`. */
export function formatTokens(tokens, { detail = false } = {}) {
	if (tokens == null) return '';
	if (detail && typeof tokens === 'object') {
		const parts = [];
		if (tokens.input != null) parts.push(`${formatCount(tokens.input)} in`);
		if (tokens.output != null) parts.push(`${formatCount(tokens.output)} out`);
		if (parts.length) return parts.join(', ');
	}
	const total = tokenTotal(tokens);
	if (total == null) return '';
	return `${formatCount(total)} ${Math.round(total) === 1 ? 'token' : 'tokens'}`;
}

/** `3 files, +42 -7` from a LaneDiffstat. */
export function formatDiffstat(diffstat) {
	if (!diffstat) return '';
	const files = Number(diffstat.filesChanged ?? (diffstat.files ? diffstat.files.length : 0)) || 0;
	const insertions = Number(diffstat.insertions ?? 0) || 0;
	const deletions = Number(diffstat.deletions ?? 0) || 0;
	if (!files && !insertions && !deletions) return 'No file changes';
	return `${files} ${files === 1 ? 'file' : 'files'}, +${insertions} -${deletions}`;
}

/** A blank run node with every field the data-driven parts read. */
export function createRunNode(input = {}) {
	const startedAt = input.startedAt ?? null;
	return {
		id: String(input.id ?? 'run'),
		kind: input.kind ?? 'run',
		title: input.title ?? input.issueId ?? 'Run',
		subtitle: input.subtitle ?? '',
		status: normalizeStatus(input.status ?? 'pending'),
		startedAt,
		durationMs: input.durationMs ?? null,
		steps: input.steps ?? null,
		tokens: input.tokens && typeof input.tokens === 'object' ? { ...input.tokens } : (input.tokens ?? null),
		meta: { ...(input.meta ?? {}) },
		output: input.output
			? { stdout: String(input.output.stdout ?? ''), stderr: String(input.output.stderr ?? '') }
			: null,
		preview: input.preview ? [...input.preview] : null,
		approval: input.approval ? { ...input.approval } : null,
		error: input.error ?? null,
		cancelled: input.cancelled ? { ...input.cancelled } : null,
		verifyResult: input.verifyResult ?? null,
		envelope: input.envelope ?? null,
		children: (input.children ?? []).map(cloneNode)
	};
}

function cloneNode(node) {
	return {
		...node,
		meta: { ...(node.meta ?? {}) },
		output: node.output ? { ...node.output } : node.output,
		preview: node.preview ? [...node.preview] : node.preview,
		approval: node.approval ? { ...node.approval } : node.approval,
		tokens: node.tokens && typeof node.tokens === 'object' ? { ...node.tokens } : node.tokens,
		cancelled: node.cancelled ? { ...node.cancelled } : node.cancelled,
		children: (node.children ?? []).map(cloneNode)
	};
}

/** Find a node in a run tree by id. */
export function findNode(node, id) {
	if (!node) return null;
	if (node.id === id) return node;
	for (const child of node.children ?? []) {
		const hit = findNode(child, id);
		if (hit) return hit;
	}
	return null;
}

/** Attach a child run under `parentId` (or the root) and return a new tree. */
export function addChildRun(root, parentId, child) {
	const next = cloneNode(root);
	const node = createRunNode(child);
	const parent = parentId == null ? null : findNode(next, parentId);
	if (parent) parent.children.push(node);
	else next.children.push(node);
	return next;
}

function findChild(node, predicate) {
	for (const child of node.children ?? []) {
		if (predicate(child)) return child;
	}
	return null;
}

function lastOfKind(node, kind) {
	const list = node.children ?? [];
	for (let i = list.length - 1; i >= 0; i--) {
		if (list[i].kind === kind) return list[i];
	}
	return null;
}

function ensureWorker(root) {
	let worker = findChild(root, (child) => child.kind === 'worker' || child.id === 'worker');
	if (!worker) {
		worker = createRunNode({ id: 'worker', kind: 'worker', title: 'Worker', status: 'running' });
		root.children.push(worker);
	}
	if (!worker.output) worker.output = { stdout: '', stderr: '' };
	return worker;
}

function appendOutput(node, stream, text) {
	if (!node.output) node.output = { stdout: '', stderr: '' };
	const key = stream === 'stderr' ? 'stderr' : 'stdout';
	if (text != null && text !== '') node.output[key] += String(text);
}

/**
 * Fold one `LaneRunEvent` into a run node. Pure: returns a new tree and leaves
 * the input untouched. Unknown event types return the tree unchanged.
 */
export function applyTraceEvent(state, event) {
	if (!state || !event || typeof event.type !== 'string') return state;
	const root = cloneNode(state);

	switch (event.type) {
		case 'approval-needed':
			root.status = 'waiting';
			root.preview = Array.isArray(event.preview)
				? event.preview.map(String)
				: event.preview
					? String(event.preview).split('\n')
					: [];
			root.approval = { state: 'waiting', reason: null };
			return root;

		case 'approval-declined':
			root.status = 'rejected';
			root.approval = { ...(root.approval ?? {}), state: 'declined', reason: event.reason ?? 'declined' };
			root.error = event.reason && event.reason !== 'declined' ? `Approval declined: ${event.reason}` : 'Approval declined.';
			return root;

		case 'run-started': {
			root.id = event.runId ?? root.id;
			root.status = 'running';
			root.startedAt = event.startedAt ?? root.startedAt;
			root.meta = {
				...root.meta,
				repo: event.repo ?? root.meta.repo,
				issueId: event.issueId ?? root.meta.issueId,
				laneId: event.laneId ?? root.meta.laneId,
				worktreePath: event.worktreePath ?? root.meta.worktreePath
			};
			if ((!root.title || root.title === 'Run') && event.issueId) root.title = event.issueId;
			if (!root.subtitle && event.repo) root.subtitle = event.repo;
			if (root.approval?.state === 'waiting') root.approval = { ...root.approval, state: 'granted' };
			return root;
		}

		case 'worker-started': {
			root.status = 'running';
			const worker = ensureWorker(root);
			worker.status = 'running';
			if (event.adapter) worker.subtitle = event.adapter;
			worker.meta = {
				...worker.meta,
				adapter: event.adapter ?? worker.meta.adapter,
				command: Array.isArray(event.command) ? [...event.command] : (event.command ?? worker.meta.command),
				cwd: event.cwd ?? worker.meta.cwd
			};
			return root;
		}

		case 'worker-output': {
			const worker = ensureWorker(root);
			appendOutput(worker, event.stream, event.text);
			return root;
		}

		case 'worker-step': {
			const worker = ensureWorker(root);
			const step = Number(event.step);
			if (Number.isFinite(step)) worker.steps = Math.max(Number(worker.steps) || 0, step);
			root.steps = worker.steps;
			return root;
		}

		case 'worker-exit': {
			const worker = ensureWorker(root);
			worker.status = event.ok ? 'success' : 'error';
			if (event.durationMs != null && Number.isFinite(Number(event.durationMs))) {
				worker.durationMs = Number(event.durationMs);
			}
			worker.meta = {
				...worker.meta,
				exitCode: event.exitCode ?? null,
				signal: event.signal ?? null
			};
			return root;
		}

		case 'verify-started': {
			root.status = 'running';
			let count = 1;
			for (const child of root.children) if (child.kind === 'verify') count++;
			const verify = createRunNode({
				id: `verify-${count}`,
				kind: 'verify',
				title: `Verify: ${event.profile ?? 'verify'}`,
				subtitle: event.command ?? '',
				status: 'running',
				output: { stdout: '', stderr: '' },
				meta: { profile: event.profile, command: event.command }
			});
			root.children.push(verify);
			return root;
		}

		case 'verify-output': {
			let verify = lastOfKind(root, 'verify');
			if (!verify) {
				verify = createRunNode({
					id: 'verify-1',
					kind: 'verify',
					title: 'Verify',
					status: 'running',
					output: { stdout: '', stderr: '' }
				});
				root.children.push(verify);
			}
			appendOutput(verify, event.stream, event.text);
			return root;
		}

		case 'verify-result': {
			const result = event.result ?? {};
			let verify = lastOfKind(root, 'verify');
			if (!verify) {
				verify = createRunNode({
					id: 'verify-1',
					kind: 'verify',
					title: `Verify: ${result.profile ?? 'verify'}`,
					subtitle: result.command ?? '',
					status: 'running'
				});
				root.children.push(verify);
			}
			verify.status = result.ok ? 'success' : 'error';
			verify.durationMs = result.durationMs == null ? verify.durationMs : Number(result.durationMs);
			if (result.command) verify.subtitle = result.command;
			verify.meta = {
				...verify.meta,
				profile: result.profile ?? verify.meta.profile,
				command: result.command ?? verify.meta.command,
				exitCode: result.exitCode ?? null
			};
			verify.verifyResult = result;
			const hasOutput = Boolean(verify.output && (verify.output.stdout || verify.output.stderr));
			if (!hasOutput && result.output) {
				const text = result.output ?? '';
				verify.output = result.ok ? { stdout: text, stderr: '' } : { stdout: '', stderr: text };
			}
			return root;
		}

		case 'run-cancelled': {
			const info = cancellationInfo(event.reason);
			root.status = 'cancelled';
			root.cancelled = { reason: info.key, message: info.message };
			for (const child of root.children) {
				if (child.status === 'running' || (child.kind === 'worker' && child.status === 'error')) {
					child.status = 'cancelled';
				}
			}
			return root;
		}

		case 'run-finished': {
			const envelope = event.envelope ?? {};
			root.envelope = envelope;
			root.status = statusForEnvelope(envelope);
			root.durationMs =
				envelope.elapsedMs != null && Number.isFinite(Number(envelope.elapsedMs))
					? Number(envelope.elapsedMs)
					: root.durationMs;
			root.tokens = envelope.tokens ?? envelope.worker?.tokens ?? root.tokens;
			root.steps = envelope.worker?.steps ?? root.steps;
			root.error = envelope.error ?? null;
			root.meta = {
				...root.meta,
				repo: envelope.repo ?? root.meta.repo,
				issueId: envelope.issueId ?? root.meta.issueId,
				laneId: envelope.laneId ?? root.meta.laneId,
				worktreePath: envelope.worktreePath ?? root.meta.worktreePath,
				baseRef: envelope.baseRef ?? root.meta.baseRef,
				goal: envelope.goal ?? root.meta.goal,
				verifyProfile: envelope.verifyProfile ?? root.meta.verifyProfile
			};

			const cancelledByPolicy =
				root.status === 'cancelled' || envelope.reason === 'timeout' || envelope.reason === 'step-budget';
			if (envelope.worker) {
				const worker = ensureWorker(root);
				worker.status = cancelledByPolicy ? 'cancelled' : envelope.worker.ok ? 'success' : 'error';
				if (envelope.worker.durationMs != null) worker.durationMs = Number(envelope.worker.durationMs);
				if (envelope.worker.steps != null) worker.steps = envelope.worker.steps;
				if (envelope.worker.tokens != null) worker.tokens = envelope.worker.tokens;
				if (envelope.worker.adapter) worker.subtitle = envelope.worker.adapter;
				worker.meta = {
					...worker.meta,
					adapter: envelope.worker.adapter ?? worker.meta.adapter,
					command: Array.isArray(envelope.worker.command) && envelope.worker.command.length
						? [...envelope.worker.command]
						: worker.meta.command,
					exitCode: envelope.worker.exitCode ?? worker.meta.exitCode ?? null,
					signal: envelope.worker.signal ?? worker.meta.signal ?? null
				};
			}

			if (Array.isArray(envelope.verify) && envelope.verify.length) {
				const existing = root.children.filter((child) => child.kind === 'verify');
				envelope.verify.forEach((result, index) => {
					let verify = existing[index];
					if (!verify) {
						verify = createRunNode({
							id: `verify-${index + 1}`,
							kind: 'verify',
							title: `Verify: ${result.profile ?? 'verify'}`,
							subtitle: result.command ?? '',
							status: result.ok ? 'success' : 'error',
							output: {
								stdout: result.ok ? (result.output ?? '') : '',
								stderr: result.ok ? '' : (result.output ?? '')
							}
						});
						root.children.push(verify);
					}
					verify.status = result.ok ? 'success' : 'error';
					if (result.durationMs != null) verify.durationMs = Number(result.durationMs);
					if (result.command) verify.subtitle = result.command;
					const hasOutput = Boolean(verify.output && (verify.output.stdout || verify.output.stderr));
					if (!hasOutput && result.output) {
						verify.output = result.ok
							? { stdout: result.output, stderr: '' }
							: { stdout: '', stderr: result.output };
					}
					verify.meta = {
						...verify.meta,
						profile: result.profile ?? verify.meta.profile,
						command: result.command ?? verify.meta.command,
						exitCode: result.exitCode ?? verify.meta.exitCode ?? null
					};
					verify.verifyResult = result;
				});
			}

			if (envelope.reason === 'approval-declined') {
				root.approval = { ...(root.approval ?? {}), state: 'declined', reason: root.approval?.reason ?? 'declined' };
			}
			return root;
		}

		default:
			return state;
	}
}

/**
 * Build a run tree from a LaneRunEvent stream. `initial` seeds the root node
 * (title, issueId, goal, repo), because approval-needed arrives before run-started.
 */
export function foldTraceEvents(events = [], initial = {}) {
	let root = createRunNode({
		id: initial.runId ?? initial.id ?? 'run',
		kind: initial.kind ?? 'run',
		title: initial.title ?? initial.goal ?? initial.issueId ?? 'Run',
		subtitle: initial.subtitle ?? '',
		status: initial.status ?? 'pending',
		meta: { ...(initial.meta ?? {}) },
		children: initial.children ?? []
	});
	for (const event of events ?? []) root = applyTraceEvent(root, event);
	return root;
}

/**
 * Incremental run-tree state for live `LaneRunEvent` streams. Each push calls
 * applyTraceEvent once instead of refolding the full event list.
 */
export function createTraceStore(initial = {}) {
	let node = foldTraceEvents([], initial);
	let eventCount = 0;
	let revision = 0;
	const listeners = new Set();
	const notify = () => {
		revision += 1;
		for (const listener of [...listeners]) listener(node, revision);
	};
	return {
		get node() {
			return node;
		},
		get eventCount() {
			return eventCount;
		},
		get revision() {
			return revision;
		},
		push(event) {
			eventCount += 1;
			const next = applyTraceEvent(node, event);
			if (next === node) return node;
			node = next;
			notify();
			return node;
		},
		pushAll(events = []) {
			for (const event of events ?? []) this.push(event);
			return node;
		},
		reset(nextInitial = {}) {
			node = foldTraceEvents([], nextInitial);
			eventCount = 0;
			notify();
			return node;
		},
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		}
	};
}
