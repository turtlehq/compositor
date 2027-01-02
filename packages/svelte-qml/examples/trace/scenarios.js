// Scripted LaneRunEvent streams for the dual-target trace demo. The shapes
// match turtle-agent's `LaneRunEvent` and `LaneRunEnvelope`.

export const DEMO_RUN = {
	runId: 'lr-trace-demo',
	repo: 'turtleui',
	issueId: 'TRL-41',
	laneId: 'agent:trace',
	worktreePath: '/tmp/turtleui-lane-trace',
	baseRef: 'main',
	goal: 'Add full subagent trace components to the shared Svelte UI kit',
	verifyProfile: 'test'
};

export const APPROVAL_PREVIEW = [
	'Repo: turtleui (/Users/trentbrew/repos/turtlehq/turtleui)',
	'Issue: TRL-41: Layer-2 trace components',
	'Base: main',
	'Lane: agent:trace',
	'Paths: packages/svelte-qml/src/ui/trace',
	'Verify: test (node --test test/*.test.mjs)',
	'Budget: timeout 120s, max steps 8',
	'Goal: Add full subagent trace components to the shared Svelte UI kit'
];

export const INITIAL = {
	title: 'TRL-41: Layer-2 trace components',
	subtitle: 'turtleui · main',
	status: 'pending',
	meta: {
		repo: DEMO_RUN.repo,
		issueId: DEMO_RUN.issueId,
		goal: DEMO_RUN.goal
	}
};

export const SCENARIOS = [
	{ id: 'pass', label: 'Passing run', note: 'Approval, worker stream, verify, ready for review' },
	{ id: 'verify-fail', label: 'Verify fails', note: 'Verification failure with output and error' },
	{ id: 'timeout', label: 'Timed out', note: 'Worker cancelled by the run timeout' }
];

const TOKENS = { input: 1280, output: 420, total: 1700 };

const CHANGED_FILES = [
	'packages/svelte-qml/src/ui/trace/model.js',
	'packages/svelte-qml/src/ui/trace/RunTree.svelte',
	'packages/svelte-qml/examples/trace/App.svelte'
];

const DIFFSTAT = {
	filesChanged: 3,
	insertions: 142,
	deletions: 18,
	files: [
		{ path: 'packages/svelte-qml/src/ui/trace/model.js', additions: 96, deletions: 4 },
		{ path: 'packages/svelte-qml/src/ui/trace/RunTree.svelte', additions: 38, deletions: 12 },
		{ path: 'packages/svelte-qml/examples/trace/App.svelte', additions: 8, deletions: 2 }
	]
};

const MANUAL_COMMANDS = {
	inspect: 'cd /tmp/turtleui-lane-trace && git status --short',
	diff: 'git -C /tmp/turtleui-lane-trace diff',
	promote: 'trellis lane promote agent:trace --dry-run --explain',
	drop: 'git worktree remove --force /tmp/turtleui-lane-trace'
};

function worker(overrides = {}) {
	return {
		adapter: 'codex',
		command: ['codex', 'exec', '--full-auto'],
		exitCode: 0,
		signal: null,
		ok: true,
		durationMs: 1840,
		steps: 3,
		tokens: TOKENS,
		...overrides
	};
}

function verify(overrides = {}) {
	return {
		profile: 'test',
		command: 'node --test test/*.test.mjs',
		ok: true,
		exitCode: 0,
		output: 'ok 48 - trace model folds events\nok 49 - trace RunTree mounts nested runs\n# pass 49\n# fail 0',
		durationMs: 420,
		...overrides
	};
}

function envelope(input = {}) {
	return {
		version: 1,
		runId: DEMO_RUN.runId,
		repo: DEMO_RUN.repo,
		issueId: DEMO_RUN.issueId,
		laneId: DEMO_RUN.laneId,
		worktreePath: DEMO_RUN.worktreePath,
		baseRef: DEMO_RUN.baseRef,
		goal: DEMO_RUN.goal,
		verifyProfile: DEMO_RUN.verifyProfile,
		worker: worker(),
		changedFiles: CHANGED_FILES,
		diffstat: DIFFSTAT,
		diff: { bytes: 5120, hash: 'a4c1f9e2b7d8', truncated: false },
		verify: [verify()],
		elapsedMs: 2480,
		tokens: TOKENS,
		nextBaton: 'ready-for-review',
		reason: 'passed',
		error: null,
		promoted: false,
		manualCommands: MANUAL_COMMANDS,
		...input
	};
}

export function declinedEnvelope() {
	return envelope({
		worker: null,
		changedFiles: [],
		diffstat: { filesChanged: 0, insertions: 0, deletions: 0, files: [] },
		verify: [],
		elapsedMs: 120,
		tokens: null,
		nextBaton: 'rejected',
		reason: 'approval-declined',
		error: 'Approval declined.'
	});
}

export function cancelledEnvelope() {
	return envelope({
		worker: worker({
			exitCode: null,
			signal: 'SIGTERM',
			ok: false,
			durationMs: 1140,
			steps: 2,
			tokens: { input: 640, output: 180, total: 820 }
		}),
		changedFiles: [],
		diffstat: { filesChanged: 0, insertions: 0, deletions: 0, files: [] },
		verify: [],
		elapsedMs: 1320,
		tokens: { input: 640, output: 180, total: 820 },
		nextBaton: 'cancelled',
		reason: 'cancelled',
		error: 'Worker cancelled.'
	});
}

function timeoutEnvelope() {
	return envelope({
		worker: worker({
			exitCode: null,
			signal: 'SIGTERM',
			ok: false,
			durationMs: 2400,
			steps: 2,
			tokens: { input: 1180, output: 310, total: 1490 }
		}),
		changedFiles: [],
		diffstat: { filesChanged: 0, insertions: 0, deletions: 0, files: [] },
		verify: [],
		elapsedMs: 2620,
		tokens: { input: 1180, output: 310, total: 1490 },
		nextBaton: 'blocked',
		reason: 'timeout',
		error: 'Worker timed out after 2.4s.'
	});
}

const COMMON_START = [
	{ delay: 80, event: { type: 'run-started', runId: DEMO_RUN.runId, repo: DEMO_RUN.repo, issueId: DEMO_RUN.issueId, laneId: DEMO_RUN.laneId, worktreePath: DEMO_RUN.worktreePath, startedAt: new Date().toISOString() } },
	{ delay: 120, event: { type: 'worker-started', adapter: 'codex', command: ['codex', 'exec', '--full-auto'], cwd: DEMO_RUN.worktreePath } }
];

function workerChunks() {
	return [
		{ delay: 110, event: { type: 'worker-output', stream: 'stdout', text: '$ codex exec --full-auto\n' } },
		{ delay: 110, event: { type: 'worker-output', stream: 'stdout', text: 'Reading src/ui/trace/model.js\n' } },
		{ delay: 100, event: { type: 'worker-step', step: 1 } },
		{ delay: 110, event: { type: 'worker-output', stream: 'stdout', text: 'Writing src/ui/trace/RunTree.svelte\n' } },
		{ delay: 100, event: { type: 'worker-step', step: 2 } },
		{ delay: 110, event: { type: 'worker-output', stream: 'stdout', text: 'Adding examples/trace/App.svelte\n' } },
		{ delay: 100, event: { type: 'worker-step', step: 3 } }
	];
}

function passPlan() {
	return [
		...COMMON_START,
		...workerChunks(),
		{ delay: 120, event: { type: 'worker-exit', exitCode: 0, signal: null, durationMs: 1840, ok: true } },
		{ delay: 130, event: { type: 'verify-started', profile: 'test', command: 'node --test test/*.test.mjs' } },
		{ delay: 110, event: { type: 'verify-output', stream: 'stdout', text: 'ok 48 - trace model folds events\n' } },
		{ delay: 110, event: { type: 'verify-output', stream: 'stdout', text: 'ok 49 - trace RunTree mounts nested runs\n' } },
		{ delay: 120, event: { type: 'verify-result', result: verify() } },
		{ delay: 160, event: { type: 'run-finished', envelope: envelope() } }
	];
}

function verifyFailPlan() {
	const failed = verify({
		ok: false,
		exitCode: 1,
		output: 'ok 48 - trace model folds events\nnot ok 49 - trace RunTree mounts nested runs\n  error: expected status success\n# pass 48\n# fail 1',
		durationMs: 640
	});
	return [
		...COMMON_START,
		...workerChunks(),
		{ delay: 120, event: { type: 'worker-exit', exitCode: 0, signal: null, durationMs: 1840, ok: true } },
		{ delay: 130, event: { type: 'verify-started', profile: 'test', command: 'node --test test/*.test.mjs' } },
		{ delay: 110, event: { type: 'verify-output', stream: 'stdout', text: 'ok 48 - trace model folds events\n' } },
		{ delay: 110, event: { type: 'verify-output', stream: 'stderr', text: 'not ok 49 - trace RunTree mounts nested runs\n' } },
		{ delay: 120, event: { type: 'verify-result', result: failed } },
		{
			delay: 160,
			event: {
				type: 'run-finished',
				envelope: envelope({
					changedFiles: CHANGED_FILES.slice(0, 2),
					diffstat: {
						filesChanged: 2,
						insertions: 134,
						deletions: 16,
						files: DIFFSTAT.files.slice(0, 2)
					},
					verify: [failed],
					nextBaton: 'blocked',
					reason: 'verify-failed',
					error: 'Verification failed (exit 1).'
				})
			}
		}
	];
}

function timeoutPlan() {
	return [
		...COMMON_START,
		{ delay: 110, event: { type: 'worker-output', stream: 'stdout', text: '$ codex exec --full-auto\n' } },
		{ delay: 110, event: { type: 'worker-output', stream: 'stdout', text: 'Inspecting lane policy...\n' } },
		{ delay: 100, event: { type: 'worker-step', step: 1 } },
		{ delay: 110, event: { type: 'worker-output', stream: 'stdout', text: 'Walking repository tree...\n' } },
		{ delay: 100, event: { type: 'worker-step', step: 2 } },
		{ delay: 120, event: { type: 'worker-exit', exitCode: null, signal: 'SIGTERM', durationMs: 2400, ok: false } },
		{ delay: 120, event: { type: 'run-cancelled', reason: 'timeout' } },
		{ delay: 160, event: { type: 'run-finished', envelope: timeoutEnvelope() } }
	];
}

export function planFor(scenario) {
	switch (scenario) {
		case 'verify-fail':
			return verifyFailPlan();
		case 'timeout':
			return timeoutPlan();
		case 'pass':
		default:
			return passPlan();
	}
}
