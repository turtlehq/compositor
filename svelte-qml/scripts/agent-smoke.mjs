#!/usr/bin/env node
/**
 * Agent smoke for svelte-qml: the unit tests, every demo mounted under QV4, and
 * the main.qml selftest. The trellis stop hook runs it when .agent/verify.json
 * uiGlobs match.
 *
 * Builds go to a throwaway mirror of the project, never to dist/: a
 * `just local-dev` window reloads from there, and several agents can stop at once.
 *
 * Exit 0 = pass · 1 = a check failed · 2 = just or Qt is missing (not a regression)
 */
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { loadavg, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// The hook gives up at 90s and would leave the checks running.
const LIMIT_MS = 75_000;
const running = new Set();

const has = (name) => spawnSync('sh', ['-c', `command -v ${name}`]).status === 0;
const missing = [
	!has('just') && 'just',
	!has('qml6') && !has('qml') && 'qml6/qml',
	!has('qmltestrunner') && 'qmltestrunner'
].filter(Boolean);
if (missing.length) {
	console.error(`agent-smoke: not on PATH: ${missing.join(', ')} (macOS: brew install just qt)`);
	process.exit(2);
}

/** The project, with its own dist/. Files that find dist/ from their own path are copied. */
function mirror() {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), 'svelte-qml-smoke-')));
	const copied = ['justfile', 'main.qml', 'test'];
	for (const name of readdirSync(root)) {
		if (name === 'dist') continue;
		if (copied.includes(name)) cpSync(join(root, name), join(dir, name), { recursive: true });
		else symlinkSync(join(root, name), join(dir, name));
	}
	return dir;
}

function check(name, cmd, args, cwd) {
	return new Promise((done) => {
		// Its own process group, so a timeout also stops what the check started.
		const child = spawn(cmd, args, { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
		let output = '';
		for (const stream of [child.stdout, child.stderr]) {
			stream.setEncoding('utf8');
			stream.on('data', (text) => { output += text; });
		}
		running.add(child.pid);
		const timer = setTimeout(() => {
			output += `\nError: ${name} did not finish in ${LIMIT_MS / 1000}s (load average ${Math.round(loadavg()[0])}; on a busy machine that may be all it is)\n`;
			process.kill(-child.pid, 'SIGKILL');
		}, LIMIT_MS);
		child.on('error', (error) => { output += `\n${error}\n`; });
		child.on('close', (code) => {
			running.delete(child.pid);
			clearTimeout(timer);
			done({ name, ok: code === 0, output });
		});
	});
}

const dir = mirror();
// Each check has its own process group, so it would outlive an interrupted smoke.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
	process.on(signal, () => {
		for (const pid of running) try { process.kill(-pid, 'SIGKILL'); } catch {}
		rmSync(dir, { recursive: true, force: true });
		process.exit(1);
	});
}
let results;
try {
	const recipe = (name) => check(`just ${name}`, 'just', ['--justfile', join(dir, 'justfile'), '--working-directory', dir, name], dir);
	results = await Promise.all([
		check('unit tests', 'node', ['--test', '--test-timeout=70000', 'test/*.test.mjs'], dir),
		recipe('test-qml-mounts'),
		recipe('local-selftest')
	]);
} finally {
	rmSync(dir, { recursive: true, force: true });
}

const failed = results.filter((result) => !result.ok);
for (const { output } of failed) process.stderr.write(output);
// Last, because the hook shows an agent only the last 12 lines.
for (const { name, output } of failed) {
	const lines = output.split('\n').filter((line) => line.trim() && !line.startsWith('error: Recipe'));
	const why = lines.filter((line) => /^\s*✖ (?!failing)|^FAIL!|Error\b|SELFTEST: (could|.*missing)/.test(line));
	console.error(`agent-smoke: ${name} failed`);
	for (const line of why.length ? [...new Set(why)].slice(0, 2) : lines.slice(-2)) console.error(`  ${line.trim()}`);
}
if (failed.length) {
	const outOfTime = failed.every(({ output }) => output.includes(' did not finish in '));
	console.error(outOfTime
		? 'Out of time, so this found no bug and proves nothing either. Do not edit the app or this script for it: rerun once when the machine is quieter, or say it did not finish.'
		: 'Not in files you edited? Another tab may be mid-change (node ~/.cursor/hooks/trellis-peers.mjs --workspace .). Leave its files alone and say so.');
	process.exit(1);
}
console.log(`agent-smoke: ${results.map((result) => result.name).join(', ')} OK`);
