/**
 * Compile apps/compositor Svelte sources; collect compiler warnings (shared by CLI + verify-static).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const COMPOSITOR_SRC = join(REPO_ROOT, 'apps', 'compositor', 'src');

let compileFn = null;

async function loadCompile() {
	if (compileFn) return compileFn;
	const svelteCompiler = await import(
		pathToFileURL(join(REPO_ROOT, 'apps/compositor/node_modules/svelte/compiler/index.js')).href
	);
	const compile = svelteCompiler.compile ?? svelteCompiler.default?.compile;
	if (typeof compile !== 'function') {
		throw new Error('svelte/compiler: compile() not found (run bun install in apps/compositor)');
	}
	compileFn = compile;
	return compileFn;
}

export function listCompositorSvelteFiles(dir = COMPOSITOR_SRC) {
	const out = [];
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		const st = statSync(path);
		if (st.isDirectory()) listCompositorSvelteFiles(path).forEach((p) => out.push(p));
		else if (name.endsWith('.svelte')) out.push(path);
	}
	return out;
}

/**
 * @param {{ files?: string[], repoRoot?: string }} [opts]
 * @returns {Promise<{
 *   scanned: number,
 *   total: number,
 *   a11y: number,
 *   compiler: number,
 *   diagnostics: Array<{ id: string, kind: string, code: string, message: string, file: string, line: number, column?: number }>
 * }>}
 */
export async function scanHorizonSvelteDiagnostics(opts = {}) {
	const repoRoot = opts.repoRoot ?? REPO_ROOT;
	const compile = await loadCompile();
	const paths = opts.files?.length
		? opts.files.map((f) => (f.startsWith('/') ? f : join(repoRoot, f)))
		: listCompositorSvelteFiles(join(repoRoot, 'apps', 'compositor', 'src'));

	const diagnostics = [];

	for (const abs of paths) {
		const file = relative(repoRoot, abs).replace(/\\/g, '/');
		const source = readFileSync(abs, 'utf8');
		let result;
		try {
			result = compile(source, { filename: file, generate: false });
		} catch (err) {
			diagnostics.push({
				id: `${file}:compile`,
				kind: 'compiler',
				code: 'compile_error',
				message: err.message?.split('\n')[0] ?? String(err),
				file,
				line: err.start?.line ?? 1,
			});
			continue;
		}
		for (const w of result.warnings) {
			const kind = String(w.code ?? '').startsWith('a11y') ? 'a11y' : 'compiler';
			diagnostics.push({
				id: `${file}:${w.start?.line ?? 0}:${w.code}`,
				kind,
				code: w.code ?? 'warning',
				message: w.message?.split('\n')[0] ?? 'warning',
				file,
				line: w.start?.line ?? 1,
				column: w.start?.column ?? 0,
			});
		}
	}

	return {
		scanned: paths.length,
		total: diagnostics.length,
		a11y: diagnostics.filter((d) => d.kind === 'a11y').length,
		compiler: diagnostics.filter((d) => d.kind === 'compiler').length,
		diagnostics,
	};
}

export function formatFixPrompt(diagnostics) {
	if (!diagnostics.length) return '';
	const list = diagnostics.map((d) => {
		const where = ` (${d.file}:${d.line})`;
		return `- [${d.kind}] ${d.message}${where}`;
	});
	return [
		diagnostics.length === 1 ? 'Fix this problem:' : `Fix these ${diagnostics.length} problems:`,
		'',
		...list,
		'',
		'Find the cause before editing, keep the change small, and run `just verify-static` before commit.',
	].join('\n');
}