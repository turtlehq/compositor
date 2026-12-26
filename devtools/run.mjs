#!/usr/bin/env node
// `pnpm devtools [App.svelte]`: open the app in a window with the devtools
// agent in it, reloading on save, and run the hub until the window closes.
import { spawn } from 'node:child_process';
import { access, rm } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHub, hubPort } from './hub.mjs';

const project = fileURLToPath(new URL('..', import.meta.url));
// Its own folder, so it can run next to `just local-dev` and, on another
// port, next to a second one of these.
const outDir = `dist/devtools/${hubPort()}`;

const exists = (path) => access(path).then(() => true, () => false);

async function findQml() {
	for (const name of ['qml6', 'qml']) {
		for (const dir of (process.env.PATH ?? '').split(delimiter)) {
			if (await exists(join(dir, name))) return join(dir, name);
		}
	}
	throw new Error('No qml6 or qml on the PATH (macOS: brew install qt).');
}

const app = process.argv[2] ? resolve(process.argv[2]) : join(project, 'examples/App.svelte');
if (!(await exists(app))) throw new Error(`No such file: ${app}`);
const qml = await findQml();

const hub = createHub();
await hub.listen(hubPort()).catch((error) => {
	if (error.code !== 'EADDRINUSE') throw error;
	console.error(`Port ${hubPort()} is taken; the devtools may already be running. Set SVELTE_QML_DEVTOOLS_PORT to use another.`);
	process.exit(1);
});

await rm(join(project, outDir), { recursive: true, force: true });
const build = spawn(process.execPath, ['build.mjs', '--watch'], {
	cwd: project,
	stdio: 'inherit',
	env: { ...process.env, DEVTOOLS: '1', APP: app, OUT_DIR: outDir }
});
let window = null;

function finish(code) {
	build.kill();
	window?.kill();
	hub.close();
	process.exit(code);
}
build.on('exit', (code) => finish(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => finish(0));

while (!(await exists(join(project, outDir, 'rev.txt')))) await new Promise((done) => setTimeout(done, 100));

window = spawn(qml, ['devtools/main.qml', '--', outDir], {
	cwd: project,
	stdio: 'inherit',
	env: {
		...process.env,
		QML_XHR_ALLOW_FILE_READ: '1',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
	}
});
window.on('exit', (code) => finish(code ?? 0));
console.log(`devtools: ready on port ${hubPort()}; close the window to stop`);
