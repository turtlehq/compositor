#!/usr/bin/env node
/**
 * Passive agent telemetry parser for compositor.
 *
 * Reads local Cursor and Antigravity JSONL transcripts that touch this repo,
 * classifies tool calls by phase, detects recurring friction signatures, and
 * optionally appends/updates `.trellis/metrics/agent-sessions.jsonl`.
 *
 * Usage:
 *   node scripts/agent-telemetry.mjs [--write] [--report] [--json]
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(fileURLToPath(import.meta.url), '..', '..');
const METRICS_FILE = join(REPO_ROOT, '.trellis', 'metrics', 'agent-sessions.jsonl');
const CURSOR_TRANSCRIPTS = join(
	homedir(),
	'.cursor',
	'projects',
	'Users-trentbrew-repos-turtlehq-compositor',
	'agent-transcripts'
);
const AGY_BRAINS = join(homedir(), '.gemini', 'antigravity', 'brain');

const args = new Set(process.argv.slice(2));
const doWrite = args.has('--write');
const doJson = args.has('--json');
const doReport = args.has('--report') || !doJson;

const ROUND_TRIP_BUDGET = 25;

function emptyPhases() {
	return {
		read_search_code: 0,
		live_ui_inspect: 0,
		read_docs_rules: 0,
		read_tests: 0,
		build_and_test: 0,
		git_trellis_ops: 0,
		edit_prod_code: 0,
		edit_tests_scratch: 0,
		edit_docs_ceremony: 0,
		tool_discovery: 0,
		other: 0
	};
}

function isDocPath(p) {
	return /\/docs\/|DESIGN\.md|AGENTS\.md|SKILL\.md|\.cursor\/rules|\.trellis\/|\/issues\/|\/bugs\/|\/adr\//.test(p);
}

function isTestPath(p) {
	return /\/test\/|\/e2e\/|tst_|\/rug\//.test(p);
}

function classifyCursorCall(name, inp, friction, readCounts) {
	if (name === 'GetDynamicTools') return 'tool_discovery';
	if (name === 'CallDynamicTool') {
		const dn = String(inp?.name || inp?.toolName || '');
		if (/browser_|computer_|screenshot/.test(dn)) return 'live_ui_inspect';
		return 'other';
	}
	if (name === 'Read' || name === 'Grep' || name === 'Glob') {
		const p = String(inp?.path || '');
		if (p.includes('agent-tools/') && p.endsWith('.txt')) {
			friction.stdout_spill += 1;
		}
		if (name === 'Read' && p) {
			const key = p.split('/').slice(-3).join('/');
			readCounts.set(key, (readCounts.get(key) || 0) + 1);
		}
		if (/\.mcp\.json|devtools\/hub\.mjs|devtools\/commands\.js/.test(p)) {
			friction.live_inspect_improv += 1;
		}
		if (isDocPath(p)) return 'read_docs_rules';
		if (isTestPath(p)) return 'read_tests';
		return 'read_search_code';
	}
	if (name === 'StrReplace' || name === 'Write' || name === 'EditNotebook') {
		const p = String(inp?.path || '');
		if (isDocPath(p)) return 'edit_docs_ceremony';
		if (isTestPath(p)) return 'edit_tests_scratch';
		return 'edit_prod_code';
	}
	if (name === 'Shell') {
		const cmd = String(inp?.command || '');
		if (/horizon-check/.test(cmd)) {
			friction._horizonCheckRuns += 1;
			if (/--jobs\s+1\b/.test(cmd)) friction.flake_retry += 1;
		}
		if (/lsof\b|pgrep\b|\bPIL\b|4320\/call/.test(cmd)) {
			friction.live_inspect_improv += 1;
		}
		if (
			/horizon-check|horizon-fast|qmltestrunner|playwright|test-horizon-web|test:e2e|node --test|bun test|unit-smoke|agent:smoke|agent-smoke|build\.mjs|sync-formula-motion|sync-horizon-core/.test(
				cmd
			)
		) {
			return 'build_and_test';
		}
		if (/lsof|ps -p|pgrep|curl |PIL|screencapture|4175|4320/.test(cmd)) return 'live_ui_inspect';
		if (/\btrellis\b|\bgit\b/.test(cmd)) return 'git_trellis_ops';
		if (/\brg\b|\bgrep\b|\bsed\b|\bhead\b|\btail\b|\bls\b|\bfind\b|\bwc\b/.test(cmd)) {
			return 'read_search_code';
		}
		return 'other';
	}
	return 'other';
}

function classifyAgyCall(name, rawArgs, friction, readCounts) {
	const argsObj = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
	const strArg = (k) => String(argsObj[k] ?? '').replace(/^"|"$/g, '');
	if (name === 'read_file' || name === 'view_file') {
		const p = strArg('Path') || strArg('AbsolutePath');
		if (p) {
			const key = p.split('/').slice(-3).join('/');
			readCounts.set(key, (readCounts.get(key) || 0) + 1);
		}
		if (/\.mcp\.json|devtools\/hub\.mjs|devtools\/commands\.js/.test(p)) {
			friction.live_inspect_improv += 1;
		}
		if (isDocPath(p)) return 'read_docs_rules';
		if (isTestPath(p)) return 'read_tests';
		return 'read_search_code';
	}
	if (name === 'edit_file' || name === 'write_file' || name === 'replace_file_content') {
		const p = strArg('Path') || strArg('TargetFile');
		if (isDocPath(p)) return 'edit_docs_ceremony';
		if (isTestPath(p)) return 'edit_tests_scratch';
		return 'edit_prod_code';
	}
	if (name === 'run_command') {
		const cmd = strArg('CommandLine');
		if (/horizon-check/.test(cmd)) {
			friction._horizonCheckRuns += 1;
			if (/--jobs\s+1\b/.test(cmd)) friction.flake_retry += 1;
		}
		if (/lsof\b|pgrep\b|\bPIL\b|4320\/call/.test(cmd)) {
			friction.live_inspect_improv += 1;
		}
		if (
			/horizon-check|horizon-fast|qmltestrunner|playwright|test-horizon-web|test:e2e|node --test|bun test|unit-smoke|agent:smoke|agent-smoke|build\.mjs|sync-formula-motion|sync-horizon-core/.test(
				cmd
			)
		) {
			return 'build_and_test';
		}
		if (/lsof|ps -p|pgrep|curl |PIL|screencapture|4175|4320/.test(cmd)) return 'live_ui_inspect';
		if (/\btrellis\b|\bgit\b/.test(cmd)) return 'git_trellis_ops';
		if (/\brg\b|\bgrep\b|\bsed\b|\bhead\b|\btail\b|\bls\b|\bfind\b|\bwc\b/.test(cmd)) {
			return 'read_search_code';
		}
		return 'other';
	}
	return 'other';
}

function finalizeRecord(base, phases, friction, readCounts) {
	if (friction._horizonCheckRuns > 1) {
		friction.flake_retry += friction._horizonCheckRuns - 1;
	}
	delete friction._horizonCheckRuns;

	const hotspots = [];
	let rereadCount = 0;
	for (const [file, count] of readCounts.entries()) {
		if (count > 5) {
			rereadCount += count - 5;
			hotspots.push({ file, count });
		}
	}
	hotspots.sort((a, b) => b.count - a.count);
	friction.reread_thrash = rereadCount;
	friction.reread_hotspots = hotspots.slice(0, 5);

	const total = Object.values(phases).reduce((s, n) => s + n, 0);
	const editProdPct = total > 0 ? Number(((100 * phases.edit_prod_code) / total).toFixed(1)) : 0;
	const anomalies = [];
	if (base.assistant_round_trips > ROUND_TRIP_BUDGET) {
		anomalies.push(`round_trips>${ROUND_TRIP_BUDGET} (${base.assistant_round_trips})`);
	}
	if (base.compactions > 0) {
		anomalies.push(`compactions=${base.compactions}`);
	}
	if (friction.stdout_spill > 0) {
		anomalies.push(`stdout_spill=${friction.stdout_spill}`);
	}

	return {
		...base,
		tool_calls_total: total,
		edit_prod_pct: editProdPct,
		phases,
		friction,
		anomalies
	};
}

function parseCursorSessions() {
	if (!existsSync(CURSOR_TRANSCRIPTS)) return [];
	const results = [];
	for (const entry of readdirSync(CURSOR_TRANSCRIPTS)) {
		const dir = join(CURSOR_TRANSCRIPTS, entry);
		let st;
		try {
			st = statSync(dir);
		} catch {
			continue;
		}
		if (!st.isDirectory()) continue;
		const jpath = join(dir, `${entry}.jsonl`);
		if (!existsSync(jpath)) continue;
		const compDir = join(dir, 'compaction');
		let compactions = 0;
		if (existsSync(compDir)) {
			compactions = readdirSync(compDir).filter((f) => /^segment_\d+\.md$/.test(f)).length;
		}

		const phases = emptyPhases();
		const friction = { stdout_spill: 0, reread_thrash: 0, live_inspect_improv: 0, flake_retry: 0, _horizonCheckRuns: 0 };
		const readCounts = new Map();
		let userTurns = 0;
		let roundTrips = 0;

		const raw = readFileSync(jpath, 'utf8');
		for (const line of raw.split('\n')) {
			if (!line.trim()) continue;
			let obj;
			try {
				obj = JSON.parse(line);
			} catch {
				continue;
			}
			const role = obj.role;
			const content = obj.message?.content;
			if (!Array.isArray(content)) continue;
			if (role === 'user') {
				if (content.some((c) => c?.type === 'text' && /<user_query>/.test(c.text || ''))) {
					userTurns += 1;
				}
			} else if (role === 'assistant') {
				const toolUses = content.filter((c) => c?.type === 'tool_use');
				if (toolUses.length > 0) roundTrips += 1;
				for (const tc of toolUses) {
					const cat = classifyCursorCall(tc.name || '', tc.input || {}, friction, readCounts);
					phases[cat] += 1;
				}
			}
		}

		const updatedAt = statSync(jpath).mtime.toISOString();
		results.push(
			finalizeRecord(
				{
					key: `cursor:${entry}`,
					source: 'cursor',
					session_id: entry,
					updated_at: updatedAt,
					user_turns: userTurns,
					assistant_round_trips: roundTrips,
					compactions
				},
				phases,
				friction,
				readCounts
			)
		);
	}
	return results;
}

function parseAgySessions() {
	if (!existsSync(AGY_BRAINS)) return [];
	const results = [];
	for (const entry of readdirSync(AGY_BRAINS)) {
		const jpath = join(AGY_BRAINS, entry, '.system_generated', 'logs', 'transcript.jsonl');
		if (!existsSync(jpath)) continue;
		let raw;
		try {
			raw = readFileSync(jpath, 'utf8');
		} catch {
			continue;
		}
		if (!raw.includes('turtlehq/compositor')) continue;

		const phases = emptyPhases();
		const friction = { stdout_spill: 0, reread_thrash: 0, live_inspect_improv: 0, flake_retry: 0, _horizonCheckRuns: 0 };
		const readCounts = new Map();
		let userTurns = 0;
		let roundTrips = 0;

		for (const line of raw.split('\n')) {
			if (!line.trim()) continue;
			let obj;
			try {
				obj = JSON.parse(line);
			} catch {
				continue;
			}
			if (obj.type === 'USER_INPUT') userTurns += 1;
			if (obj.type === 'PLANNER_RESPONSE' && Array.isArray(obj.tool_calls) && obj.tool_calls.length > 0) {
				roundTrips += 1;
				for (const tc of obj.tool_calls) {
					const cat = classifyAgyCall(tc.name || '', tc.args || {}, friction, readCounts);
					phases[cat] += 1;
				}
			}
		}

		const updatedAt = statSync(jpath).mtime.toISOString();
		results.push(
			finalizeRecord(
				{
					key: `antigravity:${entry}`,
					source: 'antigravity',
					session_id: entry,
					updated_at: updatedAt,
					user_turns: userTurns,
					assistant_round_trips: roundTrips,
					compactions: 0
				},
				phases,
				friction,
				readCounts
			)
		);
	}
	return results;
}

function mergeLedger(existingPath, records) {
	const map = new Map();
	if (existsSync(existingPath)) {
		for (const line of readFileSync(existingPath, 'utf8').split('\n')) {
			if (!line.trim()) continue;
			try {
				const rec = JSON.parse(line);
				if (rec.key) map.set(rec.key, rec);
			} catch {
				// skip malformed line
			}
		}
	}
	let changed = 0;
	for (const rec of records) {
		const prev = map.get(rec.key);
		if (!prev || prev.tool_calls_total !== rec.tool_calls_total || prev.updated_at !== rec.updated_at) {
			map.set(rec.key, rec);
			changed += 1;
		}
	}
	const ordered = [...map.values()].sort((a, b) => a.updated_at.localeCompare(b.updated_at));
	mkdirSync(join(REPO_ROOT, '.trellis', 'metrics'), { recursive: true });
	writeFileSync(existingPath, ordered.map((r) => JSON.stringify(r)).join('\n') + (ordered.length ? '\n' : ''));
	return { total: ordered.length, updated: changed };
}

function percentile(values, p) {
	if (!values.length) return 0;
	const sorted = [...values].sort((a, b) => a - b);
	const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
	return sorted[idx];
}

function buildSummary(records) {
	const totalPhases = emptyPhases();
	let totalCalls = 0;
	let compSessions = 0;
	const frictionTotals = { stdout_spill: 0, reread_thrash: 0, live_inspect_improv: 0, flake_retry: 0 };
	const frictionSessions = { stdout_spill: 0, reread_thrash: 0, live_inspect_improv: 0, flake_retry: 0 };

	for (const r of records) {
		totalCalls += r.tool_calls_total;
		if (r.compactions > 0) compSessions += 1;
		for (const k of Object.keys(totalPhases)) totalPhases[k] += r.phases[k] || 0;
		for (const k of Object.keys(frictionTotals)) {
			const v = r.friction[k] || 0;
			frictionTotals[k] += v;
			if (v > 0) frictionSessions[k] += 1;
		}
	}

	const rt = records.map((r) => r.assistant_round_trips);
	const editProdShare = totalCalls > 0 ? Number(((100 * totalPhases.edit_prod_code) / totalCalls).toFixed(1)) : 0;
	const rankedFriction = Object.keys(frictionTotals)
		.map((name) => ({ name, count: frictionTotals[name], sessions: frictionSessions[name] }))
		.filter((f) => f.count > 0)
		.sort((a, b) => b.count - a.count)
		.slice(0, 5);

	return {
		sessions_analyzed: records.length,
		total_tool_calls: totalCalls,
		round_trips_median: percentile(rt, 50),
		round_trips_p90: percentile(rt, 90),
		edit_prod_share_pct: editProdShare,
		compaction_sessions: compSessions,
		ranked_friction: rankedFriction,
		anomalous_sessions: records.filter((r) => r.anomalies.length > 0).map((r) => ({
			source: r.source,
			session_id: r.session_id.slice(0, 8),
			round_trips: r.assistant_round_trips,
			calls: r.tool_calls_total,
			edit_prod_pct: r.edit_prod_pct,
			anomalies: r.anomalies
		}))
	};
}

const sessions = [...parseCursorSessions(), ...parseAgySessions()].sort((a, b) =>
	b.updated_at.localeCompare(a.updated_at)
);
let writeInfo = null;
if (doWrite) {
	writeInfo = mergeLedger(METRICS_FILE, sessions);
}
const summary = buildSummary(sessions);

if (doJson) {
	console.log(JSON.stringify({ ledger: writeInfo ? { path: basename(METRICS_FILE), ...writeInfo } : null, summary, sessions }, null, 2));
} else if (doReport) {
	console.log(`Agent Telemetry Scorecard (${summary.sessions_analyzed} sessions, ${summary.total_tool_calls} tool calls)`);
	if (writeInfo) {
		console.log(`Ledger: .trellis/metrics/agent-sessions.jsonl (${writeInfo.total} total, ${writeInfo.updated} updated)`);
	}
	console.log(
		`Round-trips: median=${summary.round_trips_median} p90=${summary.round_trips_p90} | edit_prod_code=${summary.edit_prod_share_pct}% | compactions=${summary.compaction_sessions}/${summary.sessions_analyzed}`
	);
	console.log('Top friction sources:');
	if (summary.ranked_friction.length === 0) {
		console.log('  (none detected)');
	} else {
		for (const f of summary.ranked_friction) {
			console.log(`  - ${f.name}: ${f.count} events across ${f.sessions} sessions`);
		}
	}
	console.log(`Anomalies (budget: round_trips<=${ROUND_TRIP_BUDGET}, compactions=0, stdout_spill=0): ${summary.anomalous_sessions.length}`);
	for (const a of summary.anomalous_sessions.slice(0, 10)) {
		console.log(`  - ${a.source}:${a.session_id} rt=${a.round_trips} calls=${a.calls} edit=${a.edit_prod_pct}% [${a.anomalies.join(', ')}]`);
	}
}
