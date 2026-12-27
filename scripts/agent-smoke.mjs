#!/usr/bin/env bun
/**
 * Agent UI smoke — invoked by trellis stop hook when .agent/verify.json uiGlobs match.
 * Requires dev server on devPort (playwright.config webServer can cold-start in CI).
 */
import { spawnSync } from 'node:child_process';
import net from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Align with Vite `host` + Playwright `baseURL` (IPv4); hooks may pass `localhost`. */
function normalizeDevUrl(raw) {
	const u = new URL(raw);
	if (u.hostname === 'localhost') u.hostname = '127.0.0.1';
	if (!u.pathname.endsWith('/')) u.pathname += '/';
	return u.href;
}

const baseUrl = normalizeDevUrl(
	process.env.AGENT_BASE_URL ??
		process.env.VERIFY_HEALTH_URL ??
		'http://127.0.0.1:7777/'
);

function parseBaseUrl(raw) {
	const u = new URL(raw);
	return {
		host: u.hostname || '127.0.0.1',
		port: u.port ? Number(u.port) : u.protocol === 'https:' ? 443 : 80
	};
}

function probePort(host, port, timeoutMs = 2500) {
	return new Promise((resolve) => {
		const socket = net.connect({ host, port }, () => {
			socket.end();
			resolve(true);
		});
		socket.setTimeout(timeoutMs, () => {
			socket.destroy();
			resolve(false);
		});
		socket.on('error', () => resolve(false));
	});
}

async function probeDev(baseUrl, attempts = 20) {
	const { host, port } = parseBaseUrl(baseUrl);
	for (let i = 0; i < attempts; i++) {
		if (!(await probePort(host, port))) {
			await new Promise((r) => setTimeout(r, 1000));
			continue;
		}
		try {
			const res = await fetch(baseUrl, { signal: AbortSignal.timeout(15_000) });
			if (res.ok) return true;
		} catch {
			/* retry */
		}
		await new Promise((r) => setTimeout(r, 1000));
	}
	return false;
}

/** Stop hook often fires mid-HMR; wait for consecutive OK `/` before Playwright navigates. */
async function stabilizeDev(baseUrl, attempts = 12) {
	let okStreak = 0;
	for (let i = 0; i < attempts; i++) {
		try {
			const res = await fetch(baseUrl, { signal: AbortSignal.timeout(15_000) });
			if (res.ok) {
				okStreak += 1;
				if (okStreak >= 2) return true;
			} else {
				okStreak = 0;
			}
		} catch {
			okStreak = 0;
		}
		await new Promise((r) => setTimeout(r, 500));
	}
	return false;
}

const { host, port } = parseBaseUrl(baseUrl);
let devUp = await probeDev(baseUrl, 12);
const portInUse = devUp ? true : await probePort(host, port);

if (!devUp && portInUse) {
	console.error(
		`[agent-smoke] port ${port} in use but ${baseUrl} not ready; waiting up to 180s`
	);
	const deadline = Date.now() + 180_000;
	while (!devUp && Date.now() < deadline) {
		devUp = await stabilizeDev(baseUrl, 6);
		if (!devUp) await new Promise((r) => setTimeout(r, 1500));
	}
}

if (!devUp && portInUse) {
	console.error(
		`[agent-smoke] ${host}:${port} busy but ${baseUrl} never returned HTTP 200 (exit 2)`
	);
	process.exit(2);
}

if (devUp) {
	console.error(`[agent-smoke] reusing dev at ${baseUrl}`);
} else {
	console.error(`[agent-smoke] dev not reachable at ${baseUrl}; Playwright will start webServer`);
}

const touched = process.env.AGENT_VERIFY_TOUCHED ?? '';
if (touched) {
	console.error(`[agent-smoke] ui touch: ${touched.split(',').slice(0, 8).join(', ')}`);
}

if (devUp && touched) {
	const stable = await stabilizeDev(baseUrl);
	if (!stable) {
		console.error(`[agent-smoke] dev at ${baseUrl} not stable after UI touch; continuing anyway`);
	}
}

const playwrightEnv = { ...process.env, AGENT_SMOKE: '1' };
if (devUp) {
	// HTTP OK (or we would have exited above when port was busy) — never bind 7777 twice.
	playwrightEnv.PLAYWRIGHT_SKIP_WEBSERVER = '1';
}

const result = spawnSync(
	'pnpm',
	['exec', 'playwright', 'test', 'e2e/agent-ui-smoke.spec.ts', '--reporter=line'],
	{
		cwd: root,
		stdio: 'inherit',
		env: playwrightEnv
	}
);

process.exit(result.status === 0 ? 0 : result.status ?? 1);
