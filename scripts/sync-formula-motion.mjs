#!/usr/bin/env node
// Bundle formula-motion's Horizon adapter (`src/horizon/index.ts`) into
// `src/vendor/formula-motion.js` as self-contained ES2016 ESM for Web and Qt (QV4).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

export const Q_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT_FILE = path.join(Q_ROOT, 'src/vendor/formula-motion.js');

export function resolveFormulaMotionRoot() {
	if (process.env.FORMULA_MOTION_DIR) {
		return path.resolve(process.env.FORMULA_MOTION_DIR);
	}
	const sibling = path.resolve(Q_ROOT, '../../../../../lab/sandbox/formula-motion');
	if (existsSync(path.join(sibling, 'src/horizon/index.ts'))) return sibling;
	return path.join(homedir(), 'turtle/lab/sandbox/formula-motion');
}

export async function bundleFormulaMotion(fRoot = resolveFormulaMotionRoot()) {
	const entry = path.join(fRoot, 'src/horizon/index.ts');
	if (!existsSync(entry)) {
		throw new Error(`formula-motion entry not found: ${entry}`);
	}
	const commit = execFileSync('git', ['-C', fRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
	const parseFile = path.join(fRoot, 'src/formula-core/parse.ts');
	const result = await esbuild.build({
		entryPoints: [entry],
		bundle: true,
		format: 'esm',
		target: 'es2016',
		platform: 'neutral',
		write: false,
		banner: {
			js: `// generated, do not edit\n// Source: formula-motion @ ${commit}\n// Command: node scripts/sync-formula-motion.mjs`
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
	return { commit, code: result.outputFiles[0].text };
}

function assertCleanSource(fRoot) {
	const dirty = execFileSync('git', ['-C', fRoot, 'status', '--porcelain'], {
		encoding: 'utf8'
	}).trim();
	if (dirty.length > 0) {
		throw new Error(`Refusing to sync: ${fRoot} has uncommitted changes:\n${dirty}`);
	}
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
	const fRoot = resolveFormulaMotionRoot();
	if (!existsSync(path.join(fRoot, 'src/horizon/index.ts'))) {
		console.error(`sync-formula-motion: formula-motion not found at ${fRoot}`);
		process.exit(1);
	}
	assertCleanSource(fRoot);
	const { commit, code } = await bundleFormulaMotion(fRoot);
	mkdirSync(path.dirname(OUT_FILE), { recursive: true });
	writeFileSync(OUT_FILE, code, 'utf8');
	console.log(`Synced ${OUT_FILE} from formula-motion @ ${commit.slice(0, 7)}`);
}
