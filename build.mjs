// Bundle src/ into dist/app.mjs, one ES module QML can import.
// Pass `--watch` to rebuild on save, and `--sync` to rsync into vm-svelte-qml
// and trigger live hot reload inside the running QML window.
import { build, context } from 'esbuild';
import { compile } from 'svelte/compiler';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const renderer = fileURLToPath(new URL('./src/renderer.js', import.meta.url));
const watchMode = process.argv.includes('--watch');
const syncMode = process.argv.includes('--sync');

const sshConfig = join(homedir(), '.local/state/vm/ssh_config');
const vmDir = 'vm-svelte-qml:svelte-qml/';

function hostQml(moduleFile) {
	return `import QtQuick
import "./${moduleFile}" as App

QtObject {
    required property Item stage
    required property Item parking

    Component.onCompleted: {
        const t0 = Date.now()
        App.start(stage, parking)
        console.log("SELFTEST mounted in " + (Date.now() - t0) + " ms")
    }
    Component.onDestruction: App.stop()
}
`;
}

async function pruneOldRevs() {
	const entries = await readdir('dist');
	const revs = entries
		.filter((f) => /^r\d+$/.test(f))
		.sort();
	for (const old of revs.slice(0, -2)) {
		await rm(`dist/${old}`, { recursive: true, force: true });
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
	await writeFile('dist/rev.txt', `${revFile}\n`);
	await execFileAsync('rsync', [
		'-a',
		'-e', ssh,
		'dist/rev.txt', `${vmDir}dist/rev.txt`
	]);
}

async function emitHost(isWatch) {
	const t0 = Date.now();
	if (!isWatch) {
		await writeFile('dist/Host.qml', hostQml('app.mjs'));
		await writeFile('dist/rev.txt', 'Host.qml\n');
		return;
	}
	const dir = `r${Date.now()}`;
	const revFile = `${dir}/Host.qml`;
	await mkdir(`dist/${dir}`, { recursive: true });
	await copyFile('dist/app.mjs', `dist/${dir}/app.mjs`);
	await writeFile(`dist/${revFile}`, hostQml('app.mjs'));
	await pruneOldRevs();
	if (syncMode) {
		await syncToVm(revFile);
		console.log(`hot-reload: synced ${revFile} in ${Date.now() - t0}ms`);
	} else {
		await writeFile('dist/rev.txt', `${revFile}\n`);
		console.log(`hot-reload: wrote ${revFile} in ${Date.now() - t0}ms`);
	}
}

const svelte = {
	name: 'svelte',
	setup(b) {
		b.onLoad({ filter: /\.svelte$/ }, async ({ path }) => {
			const source = await readFile(path, 'utf8');
			const { js, warnings } = compile(source, {
				filename: path,
				generate: 'client',
				dev: false,
				css: 'external',
				experimental: { customRenderer: renderer }
			});
			return {
				contents: js.code,
				warnings: warnings.map((w) => ({ text: w.message }))
			};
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
				.then(() => emitHost(watchMode))
				.catch((err) => console.error('hot-reload error:', err.message));
		});
	}
};

const options = {
	entryPoints: ['src/main.js'],
	outfile: 'dist/app.mjs',
	bundle: true,
	format: 'esm',
	platform: 'neutral',
	mainFields: ['module', 'main'],
	conditions: ['svelte-custom-renderer', 'production'],
	// QML's JS engine (V4) is not a current browser: it has no async
	// functions and no class private fields, so lower both. es2016 turns
	// async functions into generators, which V4 does run.
	target: 'es2016',
	inject: ['src/globals.js'],
	plugins: [svelte, hotReload],
	logLevel: 'info'
};

if (watchMode) {
	const ctx = await context(options);
	await ctx.watch();
	console.log('watching src/ for changes… (Ctrl+C to stop)');
} else {
	await build(options);
	await syncing;
}
