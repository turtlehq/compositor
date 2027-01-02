// Adapter from turtle-agent chat messages to Trace run nodes.
//
// Chat bubbles keep owning the conversation; this maps the run material inside
// assistant messages (tool calls, results, approval questionnaires) to the node
// shape RunTree already renders. QV4-safe: no .at(), .findLast(), .flatMap(),
// .toSorted(), or structuredClone.

import { createRunNode } from './model.js';

function asText(value) {
	if (value == null) return '';
	if (typeof value === 'string') return value;
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);
	try {
		return JSON.stringify(value, null, 2);
	} catch {
		return String(value);
	}
}

function toolNameOf(part) {
	const raw = part && part.toolName != null ? String(part.toolName) : 'tool';
	const clean = raw.replace(/_/g, ' ').trim();
	return clean || 'tool';
}

function formatArgs(args) {
	if (args == null) return '';
	if (typeof args === 'string') return args;
	if (typeof args === 'object') {
		const keys = Object.keys(args);
		if (keys.length === 0) return '';
	}
	return asText(args);
}

function resultValue(part) {
	if (!part || part.result == null) return '';
	return asText(part.result);
}

function resultError(part) {
	if (!part) return '';
	if (part.error != null && part.error !== '') return asText(part.error);
	if (part.isError === true || part.ok === false) {
		const text = resultValue(part);
		return text || 'Tool failed';
	}
	const nested = part.result;
	if (nested && typeof nested === 'object' && nested.ok === false) {
		if (nested.error != null && nested.error !== '') return asText(nested.error);
		if (nested.result != null && nested.result !== '') return asText(nested.result);
		if (nested.message != null && nested.message !== '') return asText(nested.message);
		return 'Tool failed';
	}
	return '';
}

function resultFailed(part) {
	return Boolean(resultError(part));
}

function resultStatus(part) {
	const error = resultError(part);
	if (!error) return 'success';
	if (/^(Turn cancelled|Turn interrupted|Turn ended before|Cancelled\b|The server stopped before)/i.test(error)) {
		return 'cancelled';
	}
	if (
		/declined to run|did not answer|Nobody answered|^Refused:/i.test(error) ||
		/\bskipped\b/i.test(error)
	) {
		return 'rejected';
	}
	return 'error';
}

function brief(text, failed) {
	if (!text) return failed ? 'Failed' : 'Done';
	const line = text.split('\n')[0];
	return line.length > 80 ? `${line.slice(0, 80)}…` : line;
}

function answerLooksDeclined(part) {
	const answers = part && part.answers;
	if (!answers || typeof answers !== 'object') return false;
	const keys = Object.keys(answers);
	for (let i = 0; i < keys.length; i++) {
		const value = answers[keys[i]];
		const list = Array.isArray(value) ? value : [value];
		for (let j = 0; j < list.length; j++) {
			const text = String(list[j] ?? '').toLowerCase();
			if (text === 'deny' || text === 'decline' || text === 'declined' || text === 'rejected') {
				return true;
			}
		}
	}
	return false;
}

function questionnaireStatus(part) {
	const raw = String(part && part.status != null ? part.status : 'pending')
		.trim()
		.toLowerCase();
	if (raw === 'pending') return 'waiting';
	if (raw === 'approved' || raw === 'granted' || raw === 'success') return 'success';
	if (raw === 'skipped' || raw === 'denied' || raw === 'rejected' || raw === 'declined') {
		return 'rejected';
	}
	if (raw === 'answered' || raw === 'complete' || raw === 'completed') {
		return answerLooksDeclined(part) ? 'rejected' : 'success';
	}
	return 'waiting';
}

function questionnaireTitle(part) {
	const items = part && Array.isArray(part.items) ? part.items : [];
	const first = items[0];
	if (first && first.prompt) return String(first.prompt);
	if (first && first.name) return String(first.name);
	return 'Approval';
}

function questionnaireDescription(part) {
	const items = part && Array.isArray(part.items) ? part.items : [];
	const first = items[0];
	return first && first.description ? String(first.description) : '';
}

function pendingQuestionnaire(parts) {
	for (let i = parts.length - 1; i >= 0; i--) {
		const part = parts[i];
		if (part && part.type === 'questionnaire' && questionnaireStatus(part) === 'waiting') {
			return part;
		}
	}
	return null;
}

/** Collect `tool-result` parts from every message, keyed by tool call id. */
export function collectToolResults(messages) {
	const found = {};
	for (const message of messages ?? []) {
		const parts = message && Array.isArray(message.parts) ? message.parts : [];
		for (const part of parts) {
			if (part && part.type === 'tool-result' && part.id != null) {
				found[String(part.id)] = part;
			}
		}
	}
	return found;
}

function pendingToolStatus(active, sessionStatus) {
	if (!active) return 'cancelled';
	if (sessionStatus === 'streaming' || sessionStatus === 'connecting') return 'running';
	if (sessionStatus === 'awaiting-input') return 'waiting';
	if (sessionStatus === 'error') return 'error';
	return 'cancelled';
}

function hasRunMaterial(message) {
	if (!message || message.role === 'user') return false;
	const parts = Array.isArray(message.parts) ? message.parts : [];
	for (let i = 0; i < parts.length; i++) {
		const part = parts[i];
		if (part && (part.type === 'tool-call' || part.type === 'questionnaire')) return true;
	}
	return false;
}

/**
 * Turn one assistant message into a RunTree node. Returns null for user
 * messages and for assistant replies that contain no run material.
 */
export function runNodeFromMessage(message, opts = {}) {
	if (!message || message.role === 'user') return null;
	const parts = Array.isArray(message.parts) ? message.parts : [];
	const results = opts.results || collectToolResults(opts.messages || []);
	const active = Boolean(opts.active);
	const sessionStatus = String(opts.status || '');
	const pending = pendingQuestionnaire(parts);
	const children = [];
	let hasError = false;
	let hasCancelled = false;
	let hasRejected = false;
	let toolCount = 0;
	let sawQuestionnaire = false;

	for (let i = 0; i < parts.length; i++) {
		const part = parts[i];
		if (!part) continue;
		if (part.type === 'questionnaire') {
			sawQuestionnaire = true;
			const status = questionnaireStatus(part);
			if (status === 'rejected') hasRejected = true;
			children.push(
				createRunNode({
					id: part.id != null ? String(part.id) : `question-${i}`,
					kind: 'approval',
					title: questionnaireTitle(part),
					subtitle: questionnaireDescription(part),
					status
				})
			);
			continue;
		}
		if (part.type !== 'tool-call') continue;
		toolCount += 1;
		const id = part.id != null ? String(part.id) : `tool-${i}`;
		const result = results[id] || null;
		const error = resultError(result);
		const output = resultValue(result);
		const failed = Boolean(error);
		let status = 'success';
		if (failed) status = resultStatus(result);
		else if (!result) status = pendingToolStatus(active, sessionStatus);
		if (status === 'error') hasError = true;
		if (status === 'cancelled') hasCancelled = true;
		if (status === 'rejected') hasRejected = true;
		const toolName = toolNameOf(part);
		const input = formatArgs(part.args);
		const summaryText = failed ? error : output;
		const subtitle = result
			? brief(summaryText, failed)
			: status === 'running'
				? 'Working…'
				: status === 'waiting'
					? 'Waiting for approval'
					: status === 'error'
						? 'Failed'
						: 'Stopped';
		let errorText = null;
		if (status === 'error') {
			errorText = failed ? error : active && opts.error ? String(opts.error) : 'Failed';
		}
		const cancelled =
			status === 'cancelled' ? { reason: 'cancel', message: failed ? error : '' } : null;
		children.push(
			createRunNode({
				id,
				kind: 'tool',
				title: toolName,
				subtitle,
				status,
				meta: { toolName, input },
				output:
					!failed && output
						? { stdout: output, stderr: '' }
						: failed && status === 'error' && output && output !== error
							? { stdout: output, stderr: '' }
							: null,
				error: errorText,
				cancelled
			})
		);
	}

	if (children.length === 0 && !sawQuestionnaire) return null;

	let status = 'success';
	if (pending) {
		status = 'waiting';
	} else if (active) {
		if (opts.error || sessionStatus === 'error') status = 'error';
		else if (sessionStatus === 'streaming' || sessionStatus === 'connecting') status = 'running';
		else if (sessionStatus === 'awaiting-input') status = 'waiting';
		else if (hasError) status = 'error';
		else if (hasCancelled) status = 'cancelled';
		else if (hasRejected) status = 'rejected';
	} else if (hasError) {
		status = 'error';
	} else if (hasCancelled) {
		status = 'cancelled';
	} else if (hasRejected) {
		status = 'rejected';
	}

	const key = message.id != null ? String(message.id) : `assistant-${opts.index ?? 0}`;
	const errorText = active && opts.error ? String(opts.error) : null;
	let subtitle = '';
	if (status === 'waiting') subtitle = pending ? 'Waiting for approval' : 'Waiting for input';
	else if (status === 'running') subtitle = 'Working…';
	return createRunNode({
		id: `run:${key}`,
		kind: 'run',
		title: 'Agent run',
		subtitle,
		status,
		steps: toolCount > 0 ? toolCount : null,
		error: errorText,
		cancelled: status === 'cancelled' ? { reason: 'cancel', message: '' } : null,
		children
	});
}

/**
 * Index of the assistant message that owns the current run, or -1. Only the
 * last run-bearing assistant turn after the last user message is active, even
 * when a notice or text-only message trails it.
 */
export function activeRunIndex(messages, opts = {}) {
	const list = Array.isArray(messages) ? messages : [];
	const status = opts.status != null ? opts.status : 'ready';
	if (
		status !== 'streaming' &&
		status !== 'connecting' &&
		status !== 'awaiting-input' &&
		status !== 'error'
	) {
		return -1;
	}
	let lastUser = -1;
	for (let i = 0; i < list.length; i++) {
		if (list[i] && list[i].role === 'user') lastUser = i;
	}
	for (let i = list.length - 1; i > lastUser; i--) {
		if (hasRunMaterial(list[i])) return i;
	}
	return -1;
}

/**
 * Build one run node (or null) per session message, aligned with the input
 * array. The active run is the last assistant message after the last user
 * message while the session is streaming, connecting, waiting for input, or in
 * error.
 */
export function sessionRunNodes(messages, opts = {}) {
	const list = Array.isArray(messages) ? messages : [];
	const results = collectToolResults(list);
	const status = opts.status != null ? opts.status : 'ready';
	const error = opts.error ?? null;
	const activeIndex = activeRunIndex(list, { status });
	const nodes = [];
	for (let i = 0; i < list.length; i++) {
		const message = list[i];
		if (!message || message.role === 'user') {
			nodes.push(null);
			continue;
		}
		nodes.push(
			runNodeFromMessage(message, {
				results,
				active: i === activeIndex,
				index: i,
				status,
				error
			})
		);
	}
	return nodes;
}
