import test from 'node:test';
import assert from 'node:assert/strict';
import {
	TRACE_STATUS,
	approvalState,
	cancellationInfo,
	createRunNode,
	createTraceStore,
	foldTraceEvents,
	formatCount,
	formatDiffstat,
	formatDuration,
	formatSteps,
	formatTokens,
	normalizeStatus,
	resultTitle,
	statusForEnvelope,
	statusForRunReason,
	statusInfo,
	statusLabel,
	tokenTotal,
} from '../src/ui/trace/model.js';

const envelope = (overrides = {}) => ({
	version: 1,
	runId: 'r1',
	repo: 'turtleui',
	issueId: 'TRL-41',
	laneId: 'agent:trace',
	worktreePath: '/tmp/lane',
	baseRef: 'main',
	goal: 'Add trace components',
	verifyProfile: 'test',
	worker: {
		adapter: 'codex',
		command: ['codex', 'exec'],
		exitCode: 0,
		signal: null,
		ok: true,
		durationMs: 1200,
		steps: 3,
		tokens: { input: 1280, output: 420, total: 1700 },
	},
	changedFiles: ['src/a.js'],
	diffstat: {
		filesChanged: 1,
		insertions: 8,
		deletions: 2,
		files: [{ path: 'src/a.js', additions: 8, deletions: 2 }],
	},
	verify: [{ profile: 'test', command: 'node --test', ok: true, exitCode: 0, output: 'ok', durationMs: 40 }],
	elapsedMs: 1300,
	tokens: { input: 1280, output: 420, total: 1700 },
	nextBaton: 'ready-for-review',
	reason: 'passed',
	error: null,
	...overrides,
});

test('trace: statuses normalize aliases and expose one identity', () => {
	for (const [raw, want] of [
		['pending', 'pending'],
		['', 'pending'],
		['streaming-output', 'running'],
		['IN PROGRESS', 'running'],
		['ok', 'success'],
		['ready-for-review', 'success'],
		['verify-failed', 'error'],
		['policy-violation', 'warning'],
		['needs-approval', 'waiting'],
		['timed-out', 'cancelled'],
		['approval-declined', 'rejected'],
	]) {
		assert.equal(normalizeStatus(raw), want, raw);
	}
	assert.equal(Object.keys(TRACE_STATUS).length, 8);
	assert.equal(statusInfo('streaming').mark, 'text-blue');
	assert.equal(statusLabel('streaming'), 'Running');
	assert.equal(approvalState('approved'), 'granted');
	assert.equal(approvalState('declined'), 'declined');
	assert.equal(approvalState('waiting'), 'waiting');
});

test('trace: formatters read missing and present metadata', () => {
	assert.equal(formatCount(840), '840');
	assert.equal(formatCount(1700), '1.7k');
	assert.equal(formatCount(1200000), '1.2M');
	assert.equal(formatDuration(null), '');
	assert.equal(formatDuration(420), '420ms');
	assert.equal(formatDuration(1400), '1.4s');
	assert.equal(formatDuration(134000), '2m 14s');
	assert.equal(formatSteps(1), '1 step');
	assert.equal(formatSteps(3), '3 steps');
	assert.equal(formatSteps(null), '');
	assert.equal(tokenTotal({ input: 100, output: 20 }), 120);
	assert.equal(tokenTotal({ total: 1700 }), 1700);
	assert.equal(formatTokens({ input: 1280, output: 420 }), '1.7k tokens');
	assert.equal(formatTokens({ input: 1280, output: 420 }, { detail: true }), '1.3k in, 420 out');
	assert.equal(formatDiffstat({ filesChanged: 3, insertions: 42, deletions: 7 }), '3 files, +42 -7');
	assert.equal(formatDiffstat({ filesChanged: 1, insertions: 1, deletions: 0 }), '1 file, +1 -0');
	assert.equal(formatDiffstat(null), '');
});

test('trace: run reasons map to marks and result titles', () => {
	assert.equal(statusForRunReason('passed'), 'success');
	assert.equal(statusForRunReason('verify-failed'), 'error');
	assert.equal(statusForRunReason('policy-violation'), 'warning');
	assert.equal(statusForRunReason('timeout'), 'cancelled');
	assert.equal(statusForRunReason('approval-declined'), 'rejected');
	assert.equal(statusForRunReason(undefined, 'ready-for-review'), 'success');
	assert.equal(statusForRunReason(undefined, 'blocked'), 'error');
	assert.equal(statusForEnvelope(envelope()), 'success');
	assert.equal(resultTitle(envelope()), 'Ready for review');
	assert.equal(resultTitle(envelope({ reason: 'verify-failed', nextBaton: 'blocked' })), 'Blocked: verification failed');
	assert.equal(resultTitle(envelope({ reason: 'approval-declined', nextBaton: 'rejected' })), 'Rejected: approval declined');
	assert.equal(cancellationInfo('timeout').title, 'Run timed out');
	assert.equal(cancellationInfo('step-budget').key, 'step-budget');
	assert.equal(cancellationInfo('cancel').key, 'cancel');
});

test('trace: fold folds an approval, worker, verify, and passing result', () => {
	const events = [
		{ type: 'approval-needed', preview: ['Repo: turtleui', 'Issue: TRL-41'] },
		{ type: 'run-started', runId: 'r1', repo: 'turtleui', issueId: 'TRL-41', laneId: 'agent:trace' },
		{ type: 'worker-started', adapter: 'codex', command: ['codex', 'exec'], cwd: '/tmp/lane' },
		{ type: 'worker-output', stream: 'stdout', text: 'Reading files\n' },
		{ type: 'worker-step', step: 2 },
		{ type: 'worker-output', stream: 'stderr', text: 'one warning\n' },
		{ type: 'worker-exit', ok: true, exitCode: 0, signal: null, durationMs: 1200 },
		{ type: 'verify-started', profile: 'test', command: 'node --test' },
		{ type: 'verify-output', stream: 'stdout', text: 'ok 1\n' },
		{ type: 'verify-result', result: { profile: 'test', ok: true, exitCode: 0, output: 'ok 1\n', durationMs: 40 } },
		{ type: 'run-finished', envelope: envelope() },
	];
	const root = foldTraceEvents(events, { title: 'TRL-41' });
	assert.equal(root.id, 'r1');
	assert.equal(root.status, 'success');
	assert.equal(root.durationMs, 1300);
	assert.equal(root.approval.state, 'granted');
	assert.deepEqual(root.preview, ['Repo: turtleui', 'Issue: TRL-41']);
	assert.equal(root.meta.laneId, 'agent:trace');
	assert.equal(root.steps, 3);
	const worker = root.children.find((child) => child.kind === 'worker');
	assert.equal(worker.status, 'success');
	assert.equal(worker.steps, 3);
	assert.equal(worker.meta.exitCode, 0);
	assert.equal(worker.meta.adapter, 'codex');
	assert.deepEqual(worker.meta.command, ['codex', 'exec']);
	assert.equal(worker.output.stdout, 'Reading files\n');
	assert.equal(worker.output.stderr, 'one warning\n');
	const verify = root.children.find((child) => child.kind === 'verify');
	assert.equal(verify.status, 'success');
	assert.equal(verify.subtitle, 'node --test');
	assert.equal(verify.output.stdout, 'ok 1\n');
});

test('trace: fold keeps inputs immutable and handles declined, verify-failed, timeout', () => {
	const started = foldTraceEvents([{ type: 'approval-needed', preview: ['x'] }], { title: 'T' });
	const snapshot = JSON.stringify(started);
	const declined = foldTraceEvents(
		[
			{ type: 'approval-needed', preview: ['x'] },
			{ type: 'approval-declined', reason: 'user said no' },
			{ type: 'run-finished', envelope: envelope({ worker: null, verify: [], nextBaton: 'rejected', reason: 'approval-declined', error: 'Approval declined: user said no' }) },
		],
		{ title: 'T' },
	);
	assert.equal(JSON.stringify(started), snapshot);
	assert.equal(declined.status, 'rejected');
	assert.equal(declined.approval.state, 'declined');
	assert.match(declined.error, /user said no/);

	const failed = foldTraceEvents(
		[
			{ type: 'worker-started' },
			{ type: 'worker-exit', ok: false, exitCode: 1, durationMs: 300 },
			{ type: 'verify-started', profile: 'test', command: 'node --test' },
			{ type: 'verify-result', result: { profile: 'test', ok: false, exitCode: 1, output: 'not ok', durationMs: 50 } },
			{
				type: 'run-finished',
				envelope: envelope({
					worker: { adapter: 'codex', command: ['codex'], exitCode: 1, signal: null, ok: false, durationMs: 300, steps: 1, tokens: null },
					verify: [{ profile: 'test', command: 'node --test', ok: false, exitCode: 1, output: 'not ok', durationMs: 50 }],
					nextBaton: 'blocked',
					reason: 'verify-failed',
					error: 'Verification failed (exit 1).',
				}),
			},
		],
		{ title: 'T' },
	);
	assert.equal(failed.status, 'error');
	assert.equal(failed.error, 'Verification failed (exit 1).');
	assert.equal(failed.children.find((child) => child.kind === 'verify').status, 'error');

	const timedOut = foldTraceEvents(
		[
			{ type: 'worker-started' },
			{ type: 'worker-exit', ok: false, exitCode: null, signal: 'SIGTERM', durationMs: 2400 },
			{ type: 'run-cancelled', reason: 'timeout' },
		],
		{ title: 'T' },
	);
	assert.equal(timedOut.status, 'cancelled');
	assert.equal(timedOut.cancelled.reason, 'timeout');
	assert.equal(timedOut.children[0].status, 'cancelled');
});

test('trace: createRunNode seeds a complete node and fixups fill verify output', () => {
	const node = createRunNode({ id: 'x', title: 'X', status: 'running' });
	assert.equal(node.output, null);
	assert.deepEqual(node.children, []);
	const folded = foldTraceEvents(
		[
			{ type: 'verify-started', profile: 'lint', command: 'lint' },
			{ type: 'run-finished', envelope: envelope({ verify: [{ profile: 'lint', command: 'lint', ok: false, exitCode: 2, output: 'bad', durationMs: 75 }], reason: 'verify-failed', nextBaton: 'blocked' }) },
		],
		{ title: 'T' },
	);
	const verify = folded.children.find((child) => child.kind === 'verify');
	assert.equal(verify.output.stderr, 'bad');
	assert.equal(verify.meta.exitCode, 2);
});

test('trace: createTraceStore pushes one event at a time without refolding', () => {
	const events = [
		{ type: 'approval-needed', preview: ['Repo: turtleui'] },
		{ type: 'run-started', runId: 'r-store', repo: 'turtleui', issueId: 'TRL-41' },
		{ type: 'worker-started', adapter: 'codex' },
		{ type: 'worker-output', stream: 'stdout', text: 'one\n' },
		{ type: 'worker-output', stream: 'stdout', text: 'two\n' },
		{ type: 'worker-exit', exitCode: 0, ok: true, durationMs: 100 },
		{ type: 'run-finished', envelope: envelope({ runId: 'r-store' }) },
	];
	const store = createTraceStore({ title: 'Store test' });
	const seen = [];
	const off = store.subscribe((node, revision) => seen.push([node.status, revision]));
	for (const event of events) store.push(event);
	assert.equal(store.eventCount, events.length);
	assert.equal(store.revision, events.length);
	assert.deepEqual(JSON.parse(JSON.stringify(store.node)), JSON.parse(JSON.stringify(foldTraceEvents(events, { title: 'Store test' }))));
	assert.deepEqual(seen, [
		['waiting', 1],
		['running', 2],
		['running', 3],
		['running', 4],
		['running', 5],
		['running', 6],
		['success', 7],
	]);
	const before = store.revision;
	const same = store.push({ type: 'unknown-event' });
	assert.equal(same, store.node);
	assert.equal(store.revision, before);
	assert.equal(store.eventCount, events.length + 1);
	off();
	store.reset({ title: 'Fresh' });
	assert.equal(store.eventCount, 0);
	assert.equal(store.node.title, 'Fresh');
	assert.equal(seen.length, events.length);
});
