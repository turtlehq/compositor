#!/usr/bin/env node
// Bundle horizon-layout's pure core (`src/lib/core/index.ts`) into
// `src/vendor/horizon-core.js` as self-contained ES2016 ESM for Web and Qt (QV4).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

export const Q_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT_FILE = path.join(Q_ROOT, 'src/vendor/horizon-core.js');

export function resolveHorizonRoot() {
	if (process.env.HORIZON_LAYOUT_DIR) {
		return path.resolve(process.env.HORIZON_LAYOUT_DIR);
	}
	const candidates = [
		// svelte-qml lives inside the compositor repo; core is its parent's src/lib/core.
		path.resolve(Q_ROOT, '..'),
		// Older checkouts where compositor sat beside turtleos.
		path.resolve(Q_ROOT, '../../../../../turtlehq/compositor'),
		path.join(homedir(), 'repos/turtlehq/compositor'),
		// Older `horizon-layout` checkouts (macOS dev machine / lab sandbox).
		path.resolve(Q_ROOT, '../../../../../lab/sandbox/horizon/horizon-layout'),
		path.join(homedir(), 'turtle/lab/sandbox/horizon/horizon-layout')
	];
	const found = candidates.find((dir) => existsSync(path.join(dir, 'src/lib/core/index.ts')));
	return found ?? candidates[candidates.length - 1];
}

export async function bundleHorizonCore(hRoot = resolveHorizonRoot()) {
	const entry = path.join(hRoot, 'src/lib/core/index.ts');
	if (!existsSync(entry)) {
		throw new Error(`horizon-layout core entry not found: ${entry}`);
	}
	// Stamp the committed tree hash of src/lib/core, not the repository HEAD:
	// committing the generated vendor bundle must not make provenance stale.
	const commit = execFileSync('git', ['-C', hRoot, 'rev-parse', 'HEAD:src/lib/core'], {
		encoding: 'utf8'
	}).trim();
	const result = await esbuild.build({
		entryPoints: [entry],
		absWorkingDir: hRoot,
		tsconfigRaw: '{}',
		bundle: true,
		format: 'esm',
		target: 'es2016',
		platform: 'neutral',
		write: false,
		banner: {
			js: `// generated, do not edit\n// Source: horizon-layout/src/lib/core @ ${commit}\n// Command: node scripts/sync-horizon-core.mjs`
		}
	});
	const output = result.outputFiles[0].text;
	return { commit, code: output };
}

function assertCleanCore(hRoot) {
	const dirty = execFileSync('git', ['-C', hRoot, 'status', '--porcelain', '--', 'src/lib/core'], {
		encoding: 'utf8'
	}).trim();
	if (dirty.length > 0) {
		throw new Error(
			`Refusing to sync: ${hRoot}/src/lib/core has uncommitted changes:\n${dirty}`
		);
	}
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
	const hRoot = resolveHorizonRoot();
	if (!existsSync(path.join(hRoot, 'src/lib/core/index.ts'))) {
		console.error(`sync-horizon-core: horizon-layout not found at ${hRoot}`);
		process.exit(1);
	}
	assertCleanCore(hRoot);
	const { commit, code } = await bundleHorizonCore(hRoot);
	mkdirSync(path.dirname(OUT_FILE), { recursive: true });
	writeFileSync(OUT_FILE, code, 'utf8');
	console.log(`Synced ${OUT_FILE} from horizon-layout @ ${commit.slice(0, 7)}`);
}

