#!/usr/bin/env node
// List the examples, or open one: `just example` / `just example counter`.
// `--web` serves the browser build. Agent and Horizon keep their own windows.

import { spawn } from 'node:child_process';
import { access, readdir, rm } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('..', import.meta.url));
const outDir = 'dist/explore';
const webPort = 4176;
const webPath = '/examples/explore.html';

const SKIP = new Set(['SidebarPage.svelte']);

const ALIASES = {
	app: 'examples/App.svelte',
	showcase: 'examples/App.svelte',
	counter: 'examples/Counter.svelte',
	flex: 'examples/FlexPlayground.svelte',
	flexplayground: 'examples/FlexPlayground.svelte',
	stopwatch: 'examples/Stopwatch.svelte',
	tasks: 'examples/Tasks.svelte',
	effects: 'examples/EffectsGrid.svelte',
	effectsgrid: 'examples/EffectsGrid.svelte',
	fx: 'examples/EffectsGrid.svelte',
	primitives: 'examples/Primitives.svelte',
	bits: 'examples/Bits.svelte',
	glass: 'examples/Glass.svelte',
	sidebar: 'examples/Sidebar.svelte',
	agent: 'examples/agent/App.svelte',
	horizon: '../../apps/compositor/src/App.svelte',
	compositor: '../../apps/compositor/src/App.svelte',
};

const NOTES = {
	app: 'Tabbed showcase',
	counter: 'Count clicks',
	flex: 'Flex playground',
	stopwatch: 'Timer and laps',
	tasks: 'Filterable list',
	effects: 'Shadow, blur, opacity',
	primitives: 'Box, text, icon, scroll, portal',
	bits: 'Bits and styled controls',
	glass: 'Liquid Glass panels',
	sidebar: 'Chat sidebar',
	agent: 'Pocket agent chat (`just agent`)',
	horizon: 'Horizon stage (`just horizon`)',
};

const exists = (path) => access(path).then(() => true, () => false);

function kebab(name) {
	return name
		.replace(/\.svelte$/i, '')
		.replace(/([a-z0-9])([A-Z])/g, '$1-$2')
		.toLowerCase();
}

async function catalog() {
	const rows = [];
	const seen = new Set();
	const add = (id, app, note) => {
		if (seen.has(id)) return;
		seen.add(id);
		rows.push({ id, app, note: note || app });
	};

	for (const id of ['app', 'counter', 'flex', 'stopwatch', 'tasks', 'effects', 'primitives', 'bits', 'glass', 'sidebar', 'agent', 'horizon']) {
		add(id, ALIASES[id], NOTES[id]);
	}

	for (const file of (await readdir(join(project, 'examples'))).sort()) {
		if (!file.endsWith('.svelte') || SKIP.has(file)) continue;
		const id = kebab(file);
		if (Object.values(ALIASES).includes(`examples/${file}`)) continue;
		add(id, `examples/${file}`, `examples/${file}`);
	}

	return rows;
}

function printList(rows) {
	console.log('Open one with `just example <name>` or `just example <name> --web`\n');
	const width = Math.max(...rows.map((row) => row.id.length));
	for (const row of rows) {
		console.log(`  ${row.id.padEnd(width)}  ${row.note}`);
	}
}

const CANONICAL = {
	showcase: 'app',
	flexplayground: 'flex',
	effectsgrid: 'effects',
	fx: 'effects',
};

function resolveName(name, rows) {
	const key = name.replace(/\\/g, '/').replace(/^\.\//, '');
	const lower = key.toLowerCase();
	const aliasId = CANONICAL[lower] || (ALIASES[lower] ? lower : null);
	if (aliasId && ALIASES[aliasId]) {
		return rows.find((row) => row.id === aliasId) || { id: aliasId, app: ALIASES[aliasId] };
	}

	const byId = rows.find((row) => {
		const file = row.app.split('/').pop();
		return row.id === lower || row.id === kebab(key) || kebab(file) === kebab(key);
	});
	if (byId) return byId;

	const file = key.endsWith('.svelte') ? key : `${key}.svelte`;
	const byApp = rows.find((row) => row.app === file || row.app === `examples/${file}` || row.app.toLowerCase() === lower);
	if (byApp) return byApp;

	return null;
}

async function findQml() {
	for (const name of ['qml6', 'qml']) {
		for (const dir of (process.env.PATH ?? '').split(delimiter)) {
			if (await exists(join(dir, name))) return join(dir, name);
		}
	}
	throw new Error('No qml6 or qml on the PATH (macOS: brew install qt).');
}

function spawnNode(args, env = {}) {
	return spawn(process.execPath, args, {
		cwd: project,
		stdio: 'inherit',
		env: { ...process.env, ...env },
	});
}

function waitForExit(child) {
	return new Promise((resolve) => {
		child.on('exit', (code, signal) => resolve(signal ? 1 : code ?? 0));
	});
}

async function waitRev(dir, watcher) {
	const file = join(project, dir, 'rev.txt');
	while (!(await exists(file))) {
		if (watcher.exitCode !== null) {
			throw new Error(`build exited ${watcher.exitCode} before ${dir}/rev.txt`);
		}
		await new Promise((done) => setTimeout(done, 100));
	}
}

async function runOwned(children, window) {
	const stop = () => {
		for (const child of children) child.kill();
	};
	for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
	const code = await waitForExit(window);
	stop();
	return code;
}

async function openSpecial(id, web, rest) {
	if (web) {
		const recipe = id === 'agent' ? ['agent-web'] : ['horizon-web'];
		const child = spawn('just', recipe, { cwd: project, stdio: 'inherit' });
		return waitForExit(child);
	}
	const recipe = id === 'agent' ? ['agent', ...rest] : ['horizon', ...rest];
	const child = spawn('just', recipe, { cwd: project, stdio: 'inherit' });
	return waitForExit(child);
}

async function openExample(entry, { web, noGlass, noHaptic, rest }) {
	if (entry.id === 'agent' || entry.id === 'horizon') {
		return openSpecial(entry.id, web, rest);
	}

	const env = { APP: entry.app, OUT_DIR: outDir };
	await rm(join(project, outDir), { recursive: true, force: true });
	if (web) {
		const query = [noGlass && 'no-glass', noHaptic && 'no-haptic'].filter(Boolean).join('&');
		const url = `http://127.0.0.1:${webPort}${webPath}${query ? `?${query}` : ''}`;
		console.log(`web preview: ${url}`);
		const server = spawnNode(['build.mjs', '--web', '--watch', '--serve'], { ...env, PORT: String(webPort) });
		return runOwned([server], server);
	}

	const qml = await findQml();
	const watch = spawnNode(['build.mjs', '--watch'], env);
	await waitRev(outDir, watch);
	const extra = [];
	if (noGlass) extra.push('--no-glass');
	if (noHaptic) extra.push('--no-haptic');
	extra.push(...rest);
	const window = spawn(qml, extra.length ? ['examples/explore.qml', '--', ...extra] : ['examples/explore.qml'], {
		cwd: project,
		stdio: 'inherit',
		env: {
			...process.env,
			QML_XHR_ALLOW_FILE_READ: '1',
			QT_FORCE_STDERR_LOGGING: '1',
			QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false',
		},
	});
	console.log(`${entry.id}: examples/explore.qml`);
	return runOwned([watch], window);
}

const argv = process.argv.slice(2);
const web = argv.includes('--web');
const noGlass = argv.includes('--no-glass') || process.env.SVELTE_QML_NO_GLASS === '1';
const noHaptic = argv.includes('--no-haptic') || process.env.SVELTE_QML_NO_HAPTIC === '1';
const rest = argv.filter((arg) => arg !== '--web' && arg !== '--no-glass' && arg !== '--no-haptic' && arg !== '--list');
const rows = await catalog();

if (argv.includes('--list') || rest.length === 0) {
	printList(rows);
	process.exit(0);
}

const entry = resolveName(rest[0], rows);
if (!entry) {
	console.error(`No example named '${rest[0]}'.\n`);
	printList(rows);
	process.exit(1);
}

process.exit(await openExample(entry, { web, noGlass, noHaptic, rest: rest.slice(1) }));
