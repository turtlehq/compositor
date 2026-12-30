#!/usr/bin/env node
// Bundle formula-motion's Horizon adapter (`src/horizon/index.ts`) into
// `src/vendor/formula-motion.js` as self-contained ES2016 ESM for Web and Qt (QV4).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

export const Q_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT_FILE = path.join(Q_ROOT, 'src/vendor/formula-motion.js');
export const DEFAULT_FORMULA_MOTION_ROOT = path.join(Q_ROOT, 'formula-motion');

export function resolveFormulaMotionRoot() {
	if (process.env.FORMULA_MOTION_DIR) {
		return path.resolve(process.env.FORMULA_MOTION_DIR);
	}
	return DEFAULT_FORMULA_MOTION_ROOT;
}

function git(fRoot, args) {
	return execFileSync('git', ['-C', fRoot, ...args], { encoding: 'utf8' }).trim();
}

export function formulaMotionDirty(fRoot) {
	if (!existsSync(path.join(fRoot, 'src/horizon/index.ts'))) return '';
	try {
		return git(fRoot, ['status', '--porcelain', '--', '.']);
	} catch {
		// Outside a git checkout, fall back to an empty status; the missing revision
		// check below still refuses to stamp provenance.
		return '';
	}
}

export function assertCleanSource(fRoot) {
	const dirty = formulaMotionDirty(fRoot);
	if (dirty.length > 0) {
		throw new Error(`Refusing to sync: ${fRoot} has uncommitted changes:\n${dirty}`);
	}
}

// Provenance is the committed tree hash of the canonical source directory, not
// the repository HEAD: committing the generated vendor bundle must not make the
// stamped revision stale. Source changes (and dirty state) change the tree hash.
export function sourceRevision(fRoot) {
	const top = git(fRoot, ['rev-parse', '--show-toplevel']);
	const rel = path.relative(top, fRoot).split(path.sep).join('/');
	if (!rel.startsWith('..') && rel.length > 0) {
		return git(fRoot, ['rev-parse', `HEAD:${rel}`]);
	}
	return git(fRoot, ['rev-parse', 'HEAD^{tree}']);
}

export async function bundleFormulaMotion(fRoot = resolveFormulaMotionRoot()) {
	const entry = path.join(fRoot, 'src/horizon/index.ts');
	if (!existsSync(entry)) {
		throw new Error(`formula-motion entry not found: ${entry}`);
	}
	assertCleanSource(fRoot);
	const revision = sourceRevision(fRoot);
	const parseFile = path.join(fRoot, 'src/formula-core/parse.ts');
	const result = await esbuild.build({
		entryPoints: [entry],
		absWorkingDir: fRoot,
		// Isolate the bundle from any parent tsconfig (the repo root extends a
		// generated SvelteKit config that may not exist yet).
		tsconfigRaw: '{}',
		bundle: true,
		format: 'esm',
		target: 'es2016',
		platform: 'neutral',
		write: false,
		banner: {
			js: `// generated, do not edit\n// Source: formula-motion @ ${revision}\n// Command: node scripts/sync-formula-motion.mjs`
		},
		plugins: [
			{
				name: 'qv4-regex-dotall',
				setup(build) {
					// QV4 rejects the ES2018 `s` regex flag; `[\s\S]` is identical for this match.
					build.onLoad({ filter: /formula-core\/parse\.ts$/ }, () => ({
						contents: readFileSync(parseFile, 'utf8').replace(
							'/^(\\$[a-zA-Z_]\\w*)\\((.*)\\)$/s',
							'/^(\\$[a-zA-Z_]\\w*)\\(([\\s\\S]*)\\)$/'
						),
						loader: 'ts'
					}));
				}
			}
		]
	});
	return { revision, code: result.outputFiles[0].text };
}

export function isVendoredBundleStale(fRoot = resolveFormulaMotionRoot()) {
	return bundleFormulaMotion(fRoot).then(({ code }) => {
		if (!existsSync(OUT_FILE)) return { stale: true, reason: `${OUT_FILE} is missing` };
		const actual = readFileSync(OUT_FILE, 'utf8');
		if (actual !== code) {
			return {
				stale: true,
				reason: `${OUT_FILE} is stale — run node scripts/sync-formula-motion.mjs`
			};
		}
		return { stale: false, reason: `${OUT_FILE} matches formula-motion source` };
	});
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
	const fRoot = resolveFormulaMotionRoot();
	if (!existsSync(path.join(fRoot, 'src/horizon/index.ts'))) {
		console.error(`sync-formula-motion: formula-motion not found at ${fRoot}`);
		process.exit(1);
	}
	const check = process.argv.includes('--check');
	try {
		assertCleanSource(fRoot);
		const { revision, code } = await bundleFormulaMotion(fRoot);
		if (check) {
			if (!existsSync(OUT_FILE)) {
				console.error(`sync-formula-motion: stale — ${OUT_FILE} is missing`);
				process.exit(1);
			}
			const actual = readFileSync(OUT_FILE, 'utf8');
			if (actual !== code) {
				console.error(
					`sync-formula-motion: stale — ${OUT_FILE} does not match formula-motion @ ${revision.slice(0, 7)}; run node scripts/sync-formula-motion.mjs`
				);
				process.exit(1);
			}
			console.log(`formula-motion bundle is up to date @ ${revision.slice(0, 7)}`);
			process.exit(0);
		}
		mkdirSync(path.dirname(OUT_FILE), { recursive: true });
		writeFileSync(OUT_FILE, code, 'utf8');
		console.log(`Synced ${OUT_FILE} from formula-motion @ ${revision.slice(0, 7)}`);
	} catch (error) {
		console.error(`sync-formula-motion: ${error instanceof Error ? error.message : String(error)}`);
		process.exit(1);
	}
}
