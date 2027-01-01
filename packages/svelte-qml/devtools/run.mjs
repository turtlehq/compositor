#!/usr/bin/env node
// `pnpm devtools [App.svelte]` or `just run` (--web --showcase).
// Devtools QML window + hub; optional web preview and main.qml showcase parity window.
import { spawn } from 'node:child_process';
import { access, rm } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHub, hubPort } from './hub.mjs';

const project = fileURLToPath(new URL('..', import.meta.url));
const outDir = `dist/devtools/${hubPort()}`;

const exists = (path) => access(path).then(() => true, () => false);

const argv = process.argv.slice(2);
const withWeb = argv.includes('--web');
const withShowcase = argv.includes('--showcase');
const noOpen = argv.includes('--no-open') || process.env.SVELTE_QML_NO_BROWSER === '1';
const noGlass = argv.includes('--no-glass') || process.env.SVELTE_QML_NO_GLASS === '1';
const noHaptic = argv.includes('--no-haptic') || process.env.SVELTE_QML_NO_HAPTIC === '1';
const appArg = argv.find((a) => !a.startsWith('--'));
const webPort = Number(process.env.PORT) || 4173;
const webHost = process.env.SERVE_HOST || '127.0.0.1';
const query = [noGlass && 'no-glass', noHaptic && 'no-haptic'].filter(Boolean).join('&');
const webUrl = `http://${webHost === '0.0.0.0' ? '127.0.0.1' : webHost}:${webPort}/web.html${query ? `?${query}` : ''}`;
const qmlFlags = [noGlass && '--no-glass', noHaptic && '--no-haptic'].filter(Boolean);
const qmlParityArgs = qmlFlags.length ? ['--', ...qmlFlags] : [];
const devtoolsArgs = [
	'devtools/main.qml',
	...(noGlass ? ['--no-glass'] : []),
	...(noHaptic ? ['--no-haptic'] : []),
	'--',
	outDir,
];

async function findQml() {
	for (const name of ['qml6', 'qml']) {
		for (const dir of (process.env.PATH ?? '').split(delimiter)) {
			if (await exists(join(dir, name))) return join(dir, name);
		}
	}
	throw new Error('No qml6 or qml on the PATH (macOS: brew install qt).');
}

const app = appArg ? resolve(appArg) : join(project, 'examples/App.svelte');
if (!(await exists(app))) throw new Error(`No such file: ${app}`);
const qml = await findQml();

const hub = createHub({ projectRoot: project });
await hub.listen(hubPort()).catch((error) => {
	if (error.code !== 'EADDRINUSE') throw error;
	console.error(
		`Port ${hubPort()} is taken; the devtools may already be running. Set SVELTE_QML_DEVTOOLS_PORT to use another.`,
	);
	process.exit(1);
});

await rm(join(project, outDir), { recursive: true, force: true });

/** @type {import('node:child_process').ChildProcess[]} */
const children = [];

function spawnNode(args, env = {}) {
	const child = spawn(process.execPath, args, {
		cwd: project,
		stdio: 'inherit',
		env: { ...process.env, ...env },
	});
	children.push(child);
	child.on('exit', (code) => {
		if (code != null && code !== 0) finish(code);
	});
	return child;
}

let devtoolsWindow = null;
let showcaseWindow = null;

function finish(code = 0) {
	for (const child of children) child.kill();
	devtoolsWindow?.kill();
	showcaseWindow?.kill();
	hub.close();
	process.exit(code);
}

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => finish(0));

spawnNode(['build.mjs', '--watch'], { DEVTOOLS: '1', APP: app, OUT_DIR: outDir });

if (withWeb) {
	spawnNode(['build.mjs', '--web', '--watch', '--serve'], { DEVTOOLS: '1' });
	void waitForWeb(webUrl).then((ok) => {
		if (!ok) {
			console.warn(`web preview not ready yet: ${webUrl}`);
			return;
		}
		openInBrowser(webUrl);
	});
}

if (withShowcase) {
	spawnNode(['build.mjs', '--watch']);
}

async function waitRev(dir) {
	while (!(await exists(join(project, dir, 'rev.txt')))) {
		await new Promise((done) => setTimeout(done, 100));
	}
}

async function waitForWeb(url, timeoutMs = 90_000) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		try {
			const res = await fetch(url, { signal: AbortSignal.timeout(2_000) });
			if (res.ok) return true;
		} catch {
			/* server still starting */
		}
		await new Promise((done) => setTimeout(done, 250));
	}
	return false;
}

function openInBrowser(url) {
	if (noOpen) return;
	const opts = { stdio: 'ignore', detached: true };
	if (process.platform === 'darwin') {
		spawn('open', [url], opts).unref();
	} else if (process.platform === 'win32') {
		spawn('cmd', ['/c', 'start', '', url], opts).unref();
	} else {
		spawn('xdg-open', [url], opts).unref();
	}
}

const qmlEnv = {
	QML_XHR_ALLOW_FILE_READ: '1',
	QT_FORCE_STDERR_LOGGING: '1',
	QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false',
};

await waitRev(outDir);
// The folder has to stay last: devtools/main.qml reads it from the end of the arguments.
devtoolsWindow = spawn(qml, devtoolsArgs, {
	cwd: project,
	stdio: 'inherit',
	env: { ...process.env, ...qmlEnv },
});
devtoolsWindow.on('exit', (code) => finish(code ?? 0));

if (withShowcase) {
	await waitRev('dist');
	showcaseWindow = spawn(qml, ['main.qml', ...qmlParityArgs], {
		cwd: project,
		stdio: 'inherit',
		env: { ...process.env, ...qmlEnv },
	});
	// Parity window closed alone does not stop the devtools session.
}

const lines = [`devtools hub: http://127.0.0.1:${hubPort()}`];
if (withWeb) lines.push(`web preview: ${webUrl}${noOpen ? '' : ' (opening in browser)'}`);
if (withShowcase) lines.push(`showcase: main.qml (QML parity, no DEVTOOLS bundle)${noGlass ? ', plain panels' : ''}${noHaptic ? ', no haptics' : ''}`);
console.log(lines.join('\n'));
console.log('Close the devtools window to stop all processes.');