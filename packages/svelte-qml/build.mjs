// Bundle src/ into dist/app.mjs, one ES module QML can import.
// Pass `--watch` to rebuild on save, and `--sync` to rsync into vm-svelte-qml
// and trigger live hot reload inside the running QML window.
import { build, context, transform } from 'esbuild';
import { compile, compileModule } from 'svelte/compiler';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { watch } from 'node:fs';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { homedir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HELPER, keepLastAssignments } from './tail-calls.mjs';

const SQ_ROOT = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(SQ_ROOT, '../..');
const formulaDevtoolsStub = resolve(REPO_ROOT, 'apps/compositor/src/devtools/formula-devtools-stub.js');
const formulaDevtoolsQml = resolve(REPO_ROOT, 'apps/compositor/src/devtools/formula-devtools-qml.js');
const formulaDevtoolsWeb = resolve(REPO_ROOT, 'apps/compositor/src/devtools/formula-devtools-web.js');

function formulaDevtoolsPlugin(kind) {
	return {
		name: 'horizon-formula-devtools',
		setup(b) {
			b.onResolve({ filter: /^#horizon-formula-devtools$/ }, () => ({
				path: !devtoolsMode
					? formulaDevtoolsStub
					: kind === 'web'
						? formulaDevtoolsWeb
						: formulaDevtoolsQml
			}));
		}
	};
}

const execFileAsync = promisify(execFile);
const renderer = fileURLToPath(new URL('./src/renderer.js', import.meta.url));
const rendererWeb = fileURLToPath(new URL('./src/renderer-web.js', import.meta.url));
const platformQml = fileURLToPath(new URL('./src/platform.js', import.meta.url));
const platformWeb = fileURLToPath(new URL('./src/platform-web.js', import.meta.url));
const watchMode = process.argv.includes('--watch');
const syncMode = process.argv.includes('--sync');
const webMode = process.argv.includes('--web');
const serveMode = process.argv.includes('--serve');
const serveOnly = process.argv.includes('--serve-only');
const quietMode = process.argv.includes('--quiet') || process.env.BUILD_QUIET === '1';
// Put the devtools agent in the QML bundle. `pnpm devtools` sets this.
const devtoolsMode = process.env.DEVTOOLS === '1';

// Build another app than examples/App.svelte, into its own folder:
//   APP=examples/agent/App.svelte OUT_DIR=dist/agent node build.mjs
const outDir = process.env.OUT_DIR || 'dist';
const appPath = process.env.APP ? resolve(process.env.APP) : null;

const sshConfig = join(homedir(), '.local/state/vm/ssh_config');
const vmDir = 'vm-svelte-qml:svelte-qml/';

function hostQml(moduleFile) {
	const devtools = devtoolsMode;
	const extraProps = devtools
		? `
    required property Item pickOverlay
    required property var devtoolsWindow`
		: '';
	const startCall = devtools
		? 'App.start(stage, parking, pickOverlay, devtoolsWindow)'
		: 'App.start(stage, parking)';
	return `import QtQuick
import "./${moduleFile}" as App

QtObject {
    required property Item stage
    required property Item parking${extraProps}

    Component.onCompleted: {
        const t0 = Date.now()
        ${startCall}
        console.log("SELFTEST mounted in " + (Date.now() - t0) + " ms")
    }
    Component.onDestruction: App.stop()
}
`;
}

async function pruneOldRevs() {
	const entries = await readdir(outDir);
	const revs = entries
		.filter((f) => /^r\d+$/.test(f))
		.sort();
	for (const old of revs.slice(0, -2)) {
		await rm(`${outDir}/${old}`, { recursive: true, force: true });
	}
}

async function syncToVm(revFile) {
	const ssh = `ssh -F ${sshConfig}`;
	// Sync bundles and host QML first, then rev.txt last so QML never reads a
	// revision before its files have landed.
	await execFileAsync('rsync', [
		'-a',
		'--delete',
		'--exclude', 'rev.txt',
		'-e', ssh,
		'main.qml', 'dist', vmDir
	]);
	await writeFile(`${outDir}/rev.txt`, `${revFile}\n`);
	await execFileAsync('rsync', [
		'-a',
		'-e', ssh,
		'dist/rev.txt', `${vmDir}dist/rev.txt`
	]);
}

async function emitHost() {
	const t0 = Date.now();
	// QV4 caches ES module URLs. Point rev.txt at a fresh r*/app.mjs copy on every
	// build so Alt+R and the 150ms watcher actually load new JS (not only --watch).
	const dir = `r${Date.now()}`;
	const revFile = `${dir}/Host.qml`;
	await mkdir(`${outDir}/${dir}`, { recursive: true });
	await copyFile(`${outDir}/app.mjs`, `${outDir}/${dir}/app.mjs`);
	await writeFile(`${outDir}/${revFile}`, hostQml('app.mjs'));
	await pruneOldRevs();
	await writeFile(`${outDir}/Host.qml`, hostQml('app.mjs'));
	if (syncMode) {
		await syncToVm(revFile);
		console.log(`hot-reload: synced ${revFile} in ${Date.now() - t0}ms`);
	} else {
		await writeFile(`${outDir}/rev.txt`, `${revFile}\n`);
		console.log(`hot-reload: wrote ${revFile} in ${Date.now() - t0}ms`);
	}
}

function makeSveltePlugin(rendererPath, platformPath) {
	return {
		name: 'svelte',
		setup(b) {
			b.onResolve({ filter: /^#platform$/ }, () => ({ path: platformPath }));
			if (appPath) b.onResolve({ filter: /^\.\.\/examples\/App\.svelte$/ }, () => ({ path: appPath }));
			b.onLoad({ filter: /\.svelte\.(js|ts)$/ }, async ({ path }) => {
				let source = await readFile(path, 'utf8');
				if (path.endsWith('.ts')) {
					const stripped = await transform(source, { loader: 'ts', sourcefile: path });
					source = stripped.code;
				}
				const { js, warnings } = compileModule(source, {
					filename: path,
					generate: 'client',
					dev: devtoolsMode,
					experimental: { async: true }
				});
				return {
					contents: js.code,
					loader: 'js',
					warnings: quietMode ? [] : warnings.map((w) => ({ text: w.message }))
				};
			});
			b.onLoad({ filter: /\.svelte$/ }, async ({ path }) => {
				const source = await readFile(path, 'utf8');
				const { js, warnings } = compile(source, {
					filename: path,
					generate: 'client',
					dev: devtoolsMode,
					css: 'external',
					experimental: { customRenderer: rendererPath, async: true }
				});
				return {
					contents: js.code,
					warnings: quietMode ? [] : warnings.map((w) => ({ text: w.message }))
				};
			});
		}
	};
}

const svelte = makeSveltePlugin(renderer, platformQml);

// Svelte knows an attachment in spread props by its symbol's `description`, which Qt's
// engine doesn't have: `{...props}` would drop it without a word.
const attachments = {
	name: 'attachments',
	setup(b) {
		b.onLoad({ filter: /svelte[\\/]src[\\/]internal[\\/]client[\\/]dom[\\/]elements[\\/]attributes\.js$/ }, async ({ path }) => {
			const source = await readFile(path, 'utf8');
			const contents = source.replace('symbol.description === ATTACHMENT_KEY', 'symbol.toString() === `Symbol(${ATTACHMENT_KEY})`');
			if (contents === source) throw new Error('Svelte finds attachments in another way now: see `attachments` in build.mjs');
			return { contents };
		});
	}
};

// Before `hotReload`, which hands the file to a running app.
const tailCalls = {
	name: 'tail-calls',
	setup(b) {
		b.onEnd(async (result) => {
			if (result.errors.length > 0) return;
			const file = b.initialOptions.outfile;
			const { code } = keepLastAssignments(await readFile(file, 'utf8'));
			await writeFile(file, code);
		});
	}
};

let syncing = Promise.resolve();
const hotReload = {
	name: 'hot-reload',
	setup(b) {
		b.onEnd((result) => {
			if (result.errors.length > 0) return;
			syncing = syncing
				.then(() => emitHost())
				.catch((err) => console.error('hot-reload error:', err.message));
		});
	}
};

// Qt 6's QV4::WeakMap / QV4::WeakSet crash in QV4::Value::sameValueZero after
// GC collects a key (qt6-declarative 6.12.1 on aarch64). esbuild lowers class
// `#private` fields and methods (used by Svelte 5's Batch/Boundary/BranchManager)
// to `new WeakMap()` / `new WeakSet()` *after* inject, so shadow both at module
// scope via banner using non-enumerable Symbol properties (O(1), zero leaks).
const weakBanner = `const { WeakMap, WeakSet } = (() => {
	const hasOwn = Object.prototype.hasOwnProperty;
	class WeakMap {
		constructor(it) {
			this._s = Symbol('wm');
			if (it) for (const e of it) this.set(e[0], e[1]);
		}
		has(k) { return k != null && hasOwn.call(k, this._s); }
		get(k) { return k != null && hasOwn.call(k, this._s) ? k[this._s] : undefined; }
		set(k, v) {
			if (k != null) {
				if (hasOwn.call(k, this._s)) k[this._s] = v;
				else Object.defineProperty(k, this._s, { value: v, writable: true, configurable: true, enumerable: false });
			}
			return this;
		}
		delete(k) {
			if (k != null && hasOwn.call(k, this._s)) { delete k[this._s]; return true; }
			return false;
		}
	}
	class WeakSet {
		constructor(it) {
			this._s = Symbol('ws');
			if (it) for (const v of it) this.add(v);
		}
		has(v) { return v != null && hasOwn.call(v, this._s); }
		add(v) {
			if (v != null && !hasOwn.call(v, this._s)) {
				Object.defineProperty(v, this._s, { value: true, writable: true, configurable: true, enumerable: false });
			}
			return this;
		}
		delete(v) {
			if (v != null && hasOwn.call(v, this._s)) { delete v[this._s]; return true; }
			return false;
		}
	}
	return { WeakMap, WeakSet };
})();`;

const options = {
	entryPoints: ['src/main.js'],
	outfile: `${outDir}/app.mjs`,
	bundle: true,
	nodePaths: [join(SQ_ROOT, 'node_modules'), join(REPO_ROOT, 'node_modules')],
	format: 'esm',
	platform: 'neutral',
	mainFields: ['module', 'main'],
	conditions: ['svelte-custom-renderer', 'production'],
	// QML's JS engine (V4) is not a current browser: it has no async
	// functions and no class private fields, so lower both. es2016 turns
	// async functions into generators, which V4 does run.
	target: 'es2016',
	banner: { js: `${weakBanner}\n${HELPER}` },
	// Libraries look for these on globalThis. As plain names the inject below
	// supplies them, and leaves them out of apps that never use them.
	define: Object.fromEntries(
		['fetch', 'Headers', 'Response', 'AbortController', 'AbortSignal', 'TextDecoder'].map((name) => [`globalThis.${name}`, name])
	),
	inject: ['src/globals.js', 'src/proxy.js'],
	plugins: [formulaDevtoolsPlugin('qml'), svelte, attachments, tailCalls, hotReload],
	logLevel: quietMode ? 'error' : 'info'
};

const MIME = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.ico': 'image/x-icon'
};

function startWebServer(port = 4173, host = '127.0.0.1') {
	const root = process.cwd();
	const clients = new Set();

	const server = createServer(async (req, res) => {
		const urlPath = (req.url || '/').split('?')[0];
		if (urlPath === '/__reload') {
			res.writeHead(200, {
				'Content-Type': 'text/event-stream',
				'Cache-Control': 'no-cache',
				Connection: 'keep-alive'
			});
			res.write(':\n\n');
			clients.add(res);
			req.on('close', () => clients.delete(res));
			return;
		}

		const rel = urlPath === '/' ? 'web.html' : urlPath.replace(/^\/+/, '');
		let filePath = resolve(root, rel);
		if (!filePath.startsWith(root)) {
			res.writeHead(403);
			res.end('Forbidden');
			return;
		}
		try {
			const data = await readFile(filePath);
			res.writeHead(200, {
				'Content-Type': MIME[extname(filePath)] || 'application/octet-stream',
				'Cache-Control': 'no-store'
			});
			res.end(data);
		} catch {
			// Fall back to monorepo root so /apps/compositor/* and /packages/* serve cleanly.
			const monoPath = resolve(REPO_ROOT, rel);
			if (!monoPath.startsWith(REPO_ROOT)) {
				res.writeHead(403);
				res.end('Forbidden');
				return;
			}
			try {
				const data = await readFile(monoPath);
				res.writeHead(200, {
					'Content-Type': MIME[extname(monoPath)] || 'application/octet-stream',
					'Cache-Control': 'no-store'
				});
				res.end(data);
			} catch {
				res.writeHead(404);
				res.end('Not found');
			}
		}
	});

	server.listen(port, host, () => {
		console.log(`Serving http://127.0.0.1:${port}/web.html (live reload enabled)`);
		if (host === '0.0.0.0') {
			console.log(`Guest (Omarchy NAT): http://10.0.2.2:${port}/web.html`);
		}
	});

	return () => {
		for (const res of clients) res.write('data: reload\n\n');
	};
}

if (devtoolsMode) options.plugins.unshift((await import('./devtools/esbuild.mjs')).devtools);

if (webMode) {
	const port = Number(process.env.PORT) || 4173;
	const serveHost = process.env.SERVE_HOST || '127.0.0.1';
	const notify = serveMode || serveOnly ? startWebServer(port, serveHost) : () => {};
	if (serveOnly) {
		// Static preview server only (used by playwright.horizon.config.js to skip showcase builds).
	} else {
	let builtOnce = false;
	const webReload = {
		name: 'web-reload',
		setup(b) {
			b.onEnd((result) => {
				if (result.errors.length > 0) return;
				if (builtOnce) {
					notify();
					console.log('web-reload: rebuilt dist/web.mjs');
				}
				builtOnce = true;
			});
		}
	};

	const webOptions = {
		entryPoints: ['src/main-web.js'],
		outfile: `${outDir}/web.mjs`,
		bundle: true,
		nodePaths: [join(SQ_ROOT, 'node_modules'), join(REPO_ROOT, 'node_modules')],
		format: 'esm',
		platform: 'browser',
		target: 'es2022',
		conditions: ['svelte-custom-renderer', 'browser', 'production'],
		plugins: [formulaDevtoolsPlugin('web'), makeSveltePlugin(rendererWeb, platformWeb), ...(watchMode ? [webReload] : [])],
		logLevel: quietMode ? 'error' : 'info'
	};

	if (watchMode) {
		const ctx = await context(webOptions);
		await ctx.watch();
		let htmlTimer = null;
		watch('web.html', () => {
			clearTimeout(htmlTimer);
			htmlTimer = setTimeout(() => {
				notify();
				console.log('web-reload: web.html changed');
			}, 50);
		});
		console.log('watching src/ and web.html for web changes… (Ctrl+C to stop)');
	} else {
		await build(webOptions);
	}
	}
} else if (watchMode) {
	const ctx = await context(options);
	await ctx.watch();
	console.log('watching src/ for changes… (Ctrl+C to stop)');
} else {
	await build(options);
	await syncing;
}
