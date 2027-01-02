import test from 'node:test';
import assert from 'node:assert/strict';
import {
	collectToolResults,
	runNodeFromMessage,
	activeRunIndex,
	sessionRunNodes,
} from '../src/ui/trace/session.js';

const msg = (id, role, parts) => ({ id, role, parts });

test('trace session: collect results across messages by call id', () => {
	const results = collectToolResults([
		msg('u1', 'user', [{ type: 'text', text: 'hi' }]),
		msg('a1', 'assistant', [
			{ type: 'tool-call', id: 'tc-1', toolName: 'stage_snapshot', args: {} },
			{ type: 'tool-result', id: 'tc-1', result: '3 panes ready' },
		]),
		msg('a2', 'assistant', [
			{ type: 'tool-call', id: 'tc-2', toolName: 'read_file', args: { path: 'a.js' } },
		]),
		msg('a3', 'assistant', [{ type: 'tool-result', id: 'tc-2', result: 'const a = 1' }]),
	]);
	assert.equal(results['tc-1'].result, '3 panes ready');
	assert.equal(results['tc-2'].result, 'const a = 1');
});

test('trace session: assistant text-only and user messages produce no run node', () => {
	assert.equal(runNodeFromMessage(msg('u1', 'user', [{ type: 'text', text: 'hi' }])), null);
	assert.equal(
		runNodeFromMessage(msg('a1', 'assistant', [{ type: 'text', text: 'hello' }])),
		null,
	);
});

test('trace session: tool calls map success, error, running, waiting, cancelled', () => {
	const parts = [
		{ type: 'tool-call', id: 'ok', toolName: 'stage_snapshot', args: {} },
		{ type: 'tool-call', id: 'bad', toolName: 'read_file', args: { path: 'x' } },
		{ type: 'tool-call', id: 'live', toolName: 'stage_run_command', args: {} },
		{ type: 'tool-call', id: 'later', toolName: 'search', args: { q: 'x' } },
	];
	const results = {
		ok: { type: 'tool-result', id: 'ok', result: '3 panes ready' },
		bad: { type: 'tool-result', id: 'bad', result: 'missing file', error: 'ENOENT' },
	};
	const streaming = runNodeFromMessage(msg('a1', 'assistant', parts), {
		results,
		active: true,
		status: 'streaming',
	});
	assert.equal(streaming.kind, 'run');
	assert.equal(streaming.status, 'running');
	assert.equal(streaming.steps, 4);
	const [ok, bad, live, later] = streaming.children;
	assert.equal(ok.status, 'success');
	assert.equal(ok.output.stdout, '3 panes ready');
	assert.equal(ok.error, null);
	assert.equal(ok.subtitle, '3 panes ready');
	assert.equal(bad.status, 'error');
	assert.equal(bad.error, 'ENOENT');
	assert.equal(bad.output.stdout, 'missing file');
	assert.equal(bad.subtitle, 'ENOENT');
	assert.equal(live.status, 'running');
	assert.equal(live.subtitle, 'Working…');
	assert.equal(later.status, 'running');

	const awaiting = runNodeFromMessage(msg('a1', 'assistant', parts), {
		results,
		active: true,
		status: 'awaiting-input',
	});
	assert.equal(awaiting.status, 'waiting');
	assert.equal(awaiting.children[2].status, 'waiting');
	assert.equal(awaiting.children[2].subtitle, 'Waiting for approval');

	const stopped = runNodeFromMessage(msg('a1', 'assistant', parts), {
		results,
		active: false,
		status: 'ready',
	});
	assert.equal(stopped.status, 'error');
	assert.equal(stopped.children[2].status, 'cancelled');
	assert.equal(stopped.children[2].subtitle, 'Stopped');
});

test('trace session: failed result with only isError maps to error text', () => {
	const node = runNodeFromMessage(
		msg('a1', 'assistant', [
			{ type: 'tool-call', id: 'tc-1', toolName: 'stage_run', args: {} },
		]),
		{
			results: {
				'tc-1': { type: 'tool-result', id: 'tc-1', result: 'exit 1', isError: true },
			},
			active: false,
			status: 'ready',
		},
	);
	assert.equal(node.status, 'error');
	assert.equal(node.children[0].status, 'error');
	assert.equal(node.children[0].error, 'exit 1');
});

test('trace session: questionnaires map pending, approved, and denied states', () => {
	const q = (status) => ({
		type: 'questionnaire',
		id: `q-${status}`,
		status,
		items: [
			{
				name: 'decision',
				prompt: 'Run stage_run_command?',
				description: 'desk.applyRecipe',
				choices: [{ label: 'Approve', value: 'approve' }],
			},
		],
	});
	const pending = runNodeFromMessage(
		msg('a1', 'assistant', [q('pending')]),
		{ active: true, status: 'awaiting-input' },
	);
	assert.equal(pending.status, 'waiting');
	assert.equal(pending.subtitle, 'Waiting for approval');
	assert.equal(pending.children[0].status, 'waiting');
	assert.equal(pending.children[0].title, 'Run stage_run_command?');
	assert.equal(pending.children[0].subtitle, 'desk.applyRecipe');

	const approved = runNodeFromMessage(
		msg('a2', 'assistant', [q('approved')]),
		{ active: false, status: 'ready' },
	);
	assert.equal(approved.status, 'success');
	assert.equal(approved.children[0].status, 'success');

	const denied = runNodeFromMessage(
		msg('a3', 'assistant', [q('denied')]),
		{ active: false, status: 'ready' },
	);
	assert.equal(denied.status, 'rejected');
	assert.equal(denied.children[0].status, 'rejected');
});

test('trace session: active run is the last assistant turn after the last user turn', () => {
	const messages = [
		msg('u1', 'user', [{ type: 'text', text: 'first' }]),
		msg('a1', 'assistant', [
			{ type: 'tool-call', id: 'tc-1', toolName: 'stage_snapshot', args: {} },
			{ type: 'tool-result', id: 'tc-1', result: 'done' },
		]),
		msg('u2', 'user', [{ type: 'text', text: 'second' }]),
		msg('a2', 'assistant', [
			{ type: 'tool-call', id: 'tc-2', toolName: 'read_file', args: { path: 'x' } },
		]),
	];
	const streaming = sessionRunNodes(messages, { status: 'streaming' });
	assert.equal(streaming.length, 4);
	assert.equal(streaming[0], null);
	assert.equal(streaming[1].status, 'success');
	assert.equal(streaming[2], null);
	assert.equal(streaming[3].status, 'running');
	assert.equal(streaming[3].children[0].status, 'running');

	const ready = sessionRunNodes(messages, { status: 'ready' });
	assert.equal(ready[1].status, 'success');
	assert.equal(ready[3].children[0].status, 'cancelled');
	assert.equal(ready[3].status, 'cancelled');

	const errored = sessionRunNodes(messages, { status: 'error', error: 'network down' });
	assert.equal(errored[3].status, 'error');
	assert.equal(errored[3].error, 'network down');
	assert.equal(errored[3].children[0].status, 'error');
	assert.equal(errored[3].children[0].error, 'network down');

	const connecting = sessionRunNodes(messages, { status: 'connecting' });
	assert.equal(connecting[3].status, 'running');
	assert.equal(connecting[3].children[0].status, 'running');
});

test('trace session: nested result ok false maps to error text', () => {
	const node = runNodeFromMessage(
		msg('a1', 'assistant', [
			{ type: 'tool-call', id: 'tc-1', toolName: 'stage_run', args: {} },
		]),
		{
			results: {
				'tc-1': {
					type: 'tool-result',
					id: 'tc-1',
					result: { ok: false, error: 'revision conflict' },
				},
			},
			active: false,
			status: 'ready',
		},
	);
	assert.equal(node.status, 'error');
	assert.equal(node.children[0].status, 'error');
	assert.equal(node.children[0].error, 'revision conflict');
});

test('trace session: cancelled and declined results keep their own status', () => {
	const cancelled = runNodeFromMessage(
		msg('a1', 'assistant', [
			{ type: 'tool-call', id: 'tc-1', toolName: 'stage_run', args: {} },
		]),
		{
			results: {
				'tc-1': {
					type: 'tool-result',
					id: 'tc-1',
					result: 'Turn cancelled before running.',
					error: 'Turn cancelled before running.',
				},
			},
			active: false,
			status: 'ready',
		},
	);
	assert.equal(cancelled.status, 'cancelled');
	assert.equal(cancelled.children[0].status, 'cancelled');
	assert.equal(cancelled.children[0].error, null);
	assert.equal(cancelled.children[0].cancelled.reason, 'cancel');

	const declined = runNodeFromMessage(
		msg('a2', 'assistant', [
			{ type: 'tool-call', id: 'tc-2', toolName: 'stage_run', args: {} },
		]),
		{
			results: {
				'tc-2': {
					type: 'tool-result',
					id: 'tc-2',
					error: 'The user declined to run stage_run. Do not retry it unless they ask.',
				},
			},
			active: false,
			status: 'ready',
		},
	);
	assert.equal(declined.status, 'rejected');
	assert.equal(declined.children[0].status, 'rejected');
	assert.equal(declined.children[0].error, null);
});

test('trace session: server questionnaire answered and skipped states', () => {
	const answered = runNodeFromMessage(
		msg('a1', 'assistant', [
			{
				type: 'questionnaire',
				id: 'q-1',
				status: 'answered',
				approvalFor: 'stage_run',
				answers: { decision: 'approve' },
				items: [{ name: 'decision', prompt: 'Run stage run?' }],
			},
		]),
		{ active: false, status: 'ready' },
	);
	assert.equal(answered.status, 'success');
	assert.equal(answered.children[0].status, 'success');

	const denied = runNodeFromMessage(
		msg('a2', 'assistant', [
			{
				type: 'questionnaire',
				id: 'q-2',
				status: 'answered',
				approvalFor: 'stage_run',
				answers: { decision: 'deny' },
				items: [{ name: 'decision', prompt: 'Run stage run?' }],
			},
		]),
		{ active: false, status: 'ready' },
	);
	assert.equal(denied.status, 'rejected');
	assert.equal(denied.children[0].status, 'rejected');

	const skipped = runNodeFromMessage(
		msg('a3', 'assistant', [
			{
				type: 'questionnaire',
				id: 'q-3',
				status: 'skipped',
				items: [{ name: 'decision', prompt: 'Run stage run?' }],
			},
		]),
		{ active: false, status: 'ready' },
	);
	assert.equal(skipped.status, 'rejected');
	assert.equal(skipped.children[0].status, 'rejected');
});

test('trace session: trailing notice does not hide the active run', () => {
	const messages = [
		msg('u1', 'user', [{ type: 'text', text: 'go' }]),
		msg('a1', 'assistant', [
			{ type: 'tool-call', id: 'tc-1', toolName: 'stage_run', args: {} },
		]),
		msg('a2', 'assistant', [{ type: 'text', text: 'Turn interrupted.' }]),
	];
	const nodes = sessionRunNodes(messages, { status: 'streaming' });
	assert.equal(activeRunIndex(messages, { status: 'streaming' }), 1);
	assert.equal(nodes[1].status, 'running');
	assert.equal(nodes[1].children[0].status, 'running');
	assert.equal(nodes[2], null);
	assert.equal(activeRunIndex(messages, { status: 'ready' }), -1);
});
