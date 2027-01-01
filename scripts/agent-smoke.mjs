#!/usr/bin/env node
/**
 * Agent UI smoke for turtle-ui — Trellis stop hook (.agent/verify.json).
 *
 * Fast path (always): verify-static (includes compositor Svelte a11y ratchet).
 * Slow path (when `just`/Qt on PATH): svelte-qml QML mount + selftest mirror.
 *
 * Exit 0 pass · 1 failure · 2 environment missing (not a regression)
 */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function run(name, cmd, args, cwd = root) {
	const res = spawnSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
	const out = `${res.stdout || ''}${res.stderr || ''}`.trimEnd();
	return { name, ok: res.status === 0, status: res.status ?? 1, out };
}

const staticGate = run(
	'verify-static',
	process.execPath,
	[join(root, 'packages/svelte-qml/scripts/verify-static.mjs')]
);

if (!staticGate.ok) {
	console.error('agent-smoke: verify-static failed');
	const lines = staticGate.out.split('\n').filter((l) => l.trim());
	for (const line of lines.slice(-15)) console.error(`  ${line}`);
	process.exit(1);
}

const hasJust = spawnSync('sh', ['-c', 'command -v just']).status === 0;
const hasQml = spawnSync('sh', ['-c', 'command -v qmltestrunner']).status === 0;

if (!hasJust || !hasQml) {
	console.log(
		`agent-smoke: verify-static OK (skipped QML deep smoke: ${[!hasJust && 'just', !hasQml && 'qmltestrunner'].filter(Boolean).join(', ') || 'n/a'} missing)`
	);
	process.exit(0);
}

const qmlSmoke = run(
	'svelte-qml agent-smoke',
	process.execPath,
	[join(root, 'packages/svelte-qml/scripts/agent-smoke.mjs')]
);

if (!qmlSmoke.ok) {
	console.error('agent-smoke: svelte-qml deep smoke failed');
	const lines = qmlSmoke.out.split('\n').filter((l) => l.trim());
	for (const line of lines.slice(-12)) console.error(`  ${line}`);
	process.exit(qmlSmoke.status === 2 ? 2 : 1);
}

console.log('agent-smoke: verify-static + svelte-qml mount/selftest OK');