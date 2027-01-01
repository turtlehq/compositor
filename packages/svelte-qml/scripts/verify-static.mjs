#!/usr/bin/env node
/**
 * Static contract & ratchet checker for svelte-qml / Horizon Stage.
 *
 * Fast (<2s) side-effect-free checks enforced against `.agent/budgets.json`:
 *   1. Horizon UI barrel import ban (`src/ui/index.js`)
 *   2. `#platform` export parity (`src/platform.js` vs `src/platform-web.js` via AST)
 *   3. Qt V4 banned API calls (AST across QML-targeted .js/.svelte files)
 *   4. Doc path hygiene across agent routing docs
 *   5. Structural metrics (`max_svelte_loc`, `stage_group_dup_fns`)
 *   6. Compositor Svelte compiler a11y warnings (`horizon_a11y_warnings`, via `scripts/lib/horizon-svelte-diagnostics.mjs`)
 *
 * Pass `--with-build` to also run a temporary Horizon web build and check
 * `horizon_bundle_kb` and `horizon_svelte_warnings`.
 *
 * Usage:
 *   node scripts/verify-static.mjs [--with-build] [--json]
 */
import { parse } from 'acorn';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SVELTE_QML_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(SVELTE_QML_ROOT, '../..');
const COMPOSITOR_APP_ROOT = join(REPO_ROOT, 'apps', 'compositor');
const BUDGETS_PATH = join(REPO_ROOT, '.agent', 'budgets.json');

const args = new Set(process.argv.slice(2));
const withBuild = args.has('--with-build');
const asJson = args.has('--json');

const V4_BANNED_METHODS = new Set([
	'at',
	'findLast',
	'findLastIndex',
	'flatMap',
	'toSorted',
	'toReversed',
	'toSpliced'
]);
const V4_BANNED_GLOBALS = new Set(['structuredClone']);

function walkFiles(dir, predicate, out = []) {
	if (!existsSync(dir)) return out;
	for (const entry of readdirSync(dir)) {
		if (entry === 'node_modules' || entry === 'dist' || entry === '.git') continue;
		const full = join(dir, entry);
		let st;
		try {
			st = statSync(full);
		} catch {
			continue;
		}
		if (st.isDirectory()) {
			walkFiles(full, predicate, out);
		} else if (predicate(full)) {
			out.push(full);
		}
	}
	return out;
}

function parseModule(code, file) {
	return parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
}

function extractExports(filePath) {
	const code = readFileSync(filePath, 'utf8');
	const ast = parseModule(code, filePath);
	const names = new Set();
	for (const node of ast.body) {
		if (node.type === 'ExportNamedDeclaration') {
			if (node.declaration) {
				if (node.declaration.id?.name) {
					names.add(node.declaration.id.name);
				} else if (node.declaration.declarations) {
					for (const d of node.declaration.declarations) {
						if (d.id?.name) names.add(d.id.name);
					}
				}
			}
			for (const spec of node.specifiers || []) {
				if (spec.exported?.name) names.add(spec.exported.name);
			}
		} else if (node.type === 'ExportAllDeclaration') {
			// Best-effort: resolve relative re-export target if present
			const src = node.source?.value;
			if (src && src.startsWith('.')) {
				const target = resolve(dirname(filePath), src);
				if (existsSync(target)) {
					for (const n of extractExports(target)) names.add(n);
				}
			}
		}
	}
	return names;
}

function checkPlatformParity() {
	const qmlFile = join(SVELTE_QML_ROOT, 'src', 'platform.js');
	const webFile = join(SVELTE_QML_ROOT, 'src', 'platform-web.js');
	const qmlExports = extractExports(qmlFile);
	const webExports = extractExports(webFile);
	const missingInWeb = [...qmlExports].filter((n) => !webExports.has(n)).sort();
	const missingInQml = [...webExports].filter((n) => !qmlExports.has(n)).sort();
	return {
		diff_count: missingInWeb.length + missingInQml.length,
		missing_in_web: missingInWeb,
		missing_in_qml: missingInQml
	};
}

function checkHorizonUiBarrelImports() {
	const dir = join(COMPOSITOR_APP_ROOT, 'src');
	const files = walkFiles(dir, (f) => /\.(svelte|js|mjs)$/.test(f));
	const hits = [];
	const re = /from\s+['"][^'"]*(?:src\/ui|@turtle\/svelte-qml\/ui)(?:\/index\.js)?['"]/;
	for (const file of files) {
		const lines = readFileSync(file, 'utf8').split('\n');
		for (let i = 0; i < lines.length; i++) {
			if (re.test(lines[i])) {
				hits.push({
					file: file.replace(`${REPO_ROOT}/`, ''),
					line: i + 1,
					text: lines[i].trim()
				});
			}
		}
	}
	return hits;
}

function walkAst(node, visitor) {
	if (!node || typeof node !== 'object') return;
	if (typeof node.type === 'string') visitor(node);
	for (const key of Object.keys(node)) {
		if (key === 'loc' || key === 'start' || key === 'end') continue;
		const val = node[key];
		if (Array.isArray(val)) {
			for (const item of val) walkAst(item, visitor);
		} else if (val && typeof val === 'object' && typeof val.type === 'string') {
			walkAst(val, visitor);
		}
	}
}

function extractSvelteScripts(source) {
	const blocks = [];
	const re = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
	let m;
	while ((m = re.exec(source)) !== null) {
		const lineOffset = source.slice(0, m.index).split('\n').length - 1;
		blocks.push({ code: m[1], lineOffset });
	}
	return blocks;
}

function checkV4BannedCalls() {
	const horizonDir = join(COMPOSITOR_APP_ROOT, 'src');
	const srcDir = join(SVELTE_QML_ROOT, 'src');
	const skipPath = (f) =>
		/[-.]web\.js$/.test(f) ||
		f.includes('/vendor/') ||
		f.includes('/theme/system-web.js') ||
		f.includes('/renderer-web.js');

	const files = [
		...walkFiles(horizonDir, (f) => /\.(js|mjs|svelte)$/.test(f) && !skipPath(f)),
		...walkFiles(srcDir, (f) => /\.(js|mjs|svelte)$/.test(f) && !skipPath(f))
	];

	const hits = [];
	const parseErrors = [];

	for (const file of files) {
		const rel = file.replace(`${REPO_ROOT}/`, '');
		const raw = readFileSync(file, 'utf8');
		const blocks = file.endsWith('.svelte') ? extractSvelteScripts(raw) : [{ code: raw, lineOffset: 0 }];
		for (const blk of blocks) {
			let ast;
			try {
				ast = parseModule(blk.code, file);
			} catch (err) {
				parseErrors.push({ file: rel, error: err.message });
				continue;
			}
			walkAst(ast, (node) => {
				if (node.type !== 'CallExpression') return;
				const callee = node.callee;
				const line = (node.loc?.start?.line ?? 1) + blk.lineOffset;
				if (
					callee.type === 'MemberExpression' &&
					!callee.computed &&
					callee.property?.type === 'Identifier' &&
					V4_BANNED_METHODS.has(callee.property.name)
				) {
					// Skip custom Steps.prototype.at() helper in bits/slider (`this.at(...)`, `steps.at(...)`).
					const obj = callee.object;
					const isStepsAt =
						callee.property.name === 'at' &&
						(obj.type === 'ThisExpression' ||
							(obj.type === 'MemberExpression' && obj.property?.name === 'steps') ||
							(obj.type === 'Identifier' && obj.name === 'steps'));
					if (!isStepsAt) {
						hits.push({ file: rel, line, api: `.${callee.property.name}()` });
					}
				} else if (callee.type === 'Identifier' && V4_BANNED_GLOBALS.has(callee.name)) {
					hits.push({ file: rel, line, api: `${callee.name}()` });
				}
			});
		}
	}
	return { hits, parseErrors };
}

function checkStaleDocLinks() {
	const docs = [
		{ path: join(REPO_ROOT, 'README.md'), root: REPO_ROOT },
		{ path: join(REPO_ROOT, 'AGENTS.md'), root: REPO_ROOT },
		{ path: join(SVELTE_QML_ROOT, 'AGENTS.md'), root: SVELTE_QML_ROOT },
		{ path: join(SVELTE_QML_ROOT, 'docs', 'ui.md'), root: SVELTE_QML_ROOT },
		{ path: join(SVELTE_QML_ROOT, 'docs', 'horizon.md'), root: SVELTE_QML_ROOT },
		{ path: join(REPO_ROOT, 'docs', 'bugs', 'README.md'), root: join(REPO_ROOT, 'docs', 'bugs') },
		{ path: join(REPO_ROOT, '.agents', 'skills', 'svelte-qml-horizon', 'SKILL.md'), root: REPO_ROOT }
	];

	const prefixRe = /^(?:\.\.?\/)?(?:docs|src|apps|packages|svelte-qml|examples|test|e2e|scripts|devtools|\.agents|\.claude|\.cursor|\.agent)\//;
	const extOrDirRe = /(?:\.(?:js|mjs|ts|svelte|qml|md|json|html|css|sh|yaml|yml|mdc|txt)$|\/$)/;
	const skipRe = /[*{}<>\[\]]|\.\.\.|YYYY|NNNN|^dist\/|^rug\/|\/dist\/|\/rug\/|^\.trellis\/|^apps\/compositor\/web\.html\?|^examples\/horizon\/web\.html\?/;

	const missing = [];
	for (const doc of docs) {
		if (!existsSync(doc.path)) {
			missing.push({ doc: doc.path.replace(`${REPO_ROOT}/`, ''), ref: '<doc missing>' });
			continue;
		}
		const relDoc = doc.path.replace(`${REPO_ROOT}/`, '');
		const lines = readFileSync(doc.path, 'utf8').split('\n');
		for (let i = 0; i < lines.length; i++) {
			const re = /`([^`\n]+)`/g;
			let m;
			while ((m = re.exec(lines[i])) !== null) {
				let candidate = m[1].trim();
				// Ignore commands with spaces unless it's clearly just a single path token
				if (/\s/.test(candidate)) continue;
				// Strip query string / anchor / line suffix
				candidate = candidate.split('?')[0].split('#')[0];
				if (!prefixRe.test(candidate)) continue;
				if (!extOrDirRe.test(candidate)) continue;
				if (skipRe.test(candidate)) continue;

				const cleaned = candidate.replace(/\/$/, '');
				const isSkillDoc = relDoc.includes('.agents/skills/svelte-qml-horizon/');
				const candidates = [
					resolve(doc.root, cleaned),
					resolve(dirname(doc.path), cleaned),
					resolve(REPO_ROOT, cleaned),
					...(isSkillDoc ? [resolve(SVELTE_QML_ROOT, cleaned)] : [])
				];
				if (!candidates.some((p) => existsSync(p))) {
					missing.push({ doc: relDoc, line: i + 1, ref: candidate });
				}
			}
			// Validate relative bug-report markdown links in docs/bugs/README.md
			if (relDoc === 'docs/bugs/README.md') {
				const mdRe = /\]\((20[0-9]{2}-[^)#\s]+\.md)\)/g;
				let mm;
				while ((mm = mdRe.exec(lines[i])) !== null) {
					if (!existsSync(join(doc.root, mm[1]))) {
						missing.push({ doc: relDoc, line: i + 1, ref: mm[1] });
					}
				}
			}
		}
	}
	return missing;
}

function escapeRe(s) {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function docMentions(text, symbol) {
	if (text.includes(`\`${symbol}\``)) return true;
	const re = new RegExp(`\\b${escapeRe(symbol)}\\b`);
	return re.test(text);
}

function extractTopLevelExports(file) {
	const src = readFileSync(file, 'utf8');
	const ast = parseModule(src, file);
	const names = new Set();
	for (const node of ast.body) {
		if (node.type === 'ExportNamedDeclaration') {
			if (node.declaration?.id?.name) names.add(node.declaration.id.name);
			if (node.declaration?.declarations) {
				for (const d of node.declaration.declarations) {
					if (d.id?.name) names.add(d.id.name);
				}
			}
			for (const spec of node.specifiers || []) {
				names.add(spec.exported.name ?? spec.exported.value);
			}
		} else if (node.type === 'ExportAllDeclaration' && node.exported) {
			names.add(node.exported.name ?? node.exported.value);
		}
	}
	return names;
}

function checkDocCoverage() {
	const gaps = [];
	const uiDocPath = join(SVELTE_QML_ROOT, 'docs', 'ui.md');
	const horizonDocPath = join(SVELTE_QML_ROOT, 'docs', 'horizon.md');
	const bugsReadmePath = join(REPO_ROOT, 'docs', 'bugs', 'README.md');

	const uiDoc = existsSync(uiDocPath) ? readFileSync(uiDocPath, 'utf8') : '';
	const horizonDoc = existsSync(horizonDocPath) ? readFileSync(horizonDocPath, 'utf8') : '';
	const bugsReadme = existsSync(bugsReadmePath) ? readFileSync(bugsReadmePath, 'utf8') : '';

	// 1. UI catalog: top-level PascalCase exports from src/ui/index.js
	const uiExports = extractTopLevelExports(join(SVELTE_QML_ROOT, 'src', 'ui', 'index.js'));
	for (const sym of [...uiExports].sort()) {
		if (!/^[A-Z][A-Za-z0-9]*$/.test(sym)) continue;
		if (!docMentions(uiDoc, sym)) {
			gaps.push({ surface: 'ui-catalog', symbol: sym, doc: 'packages/svelte-qml/docs/ui.md' });
		}
	}

	// 2. Contribution API exports from src/contributions.js
	const contribExports = extractExports(join(SVELTE_QML_ROOT, 'src', 'contributions.js'));
	for (const sym of [...contribExports].sort()) {
		if (!docMentions(uiDoc, sym)) {
			gaps.push({ surface: 'contributions-api', symbol: sym, doc: 'packages/svelte-qml/docs/ui.md' });
		}
	}

	// 3. Compositor menu regions from apps/compositor/src/contributions/*.js
	const contribDir = join(COMPOSITOR_APP_ROOT, 'src', 'contributions');
	if (existsSync(contribDir)) {
		const regions = new Set();
		const regionRe = /\bregion\s*:\s*['"]([^'"]+)['"]/g;
		for (const file of walkFiles(contribDir, (f) => f.endsWith('.js'))) {
			const raw = readFileSync(file, 'utf8');
			let m;
			while ((m = regionRe.exec(raw)) !== null) regions.add(m[1]);
		}
		for (const region of [...regions].sort()) {
			if (!horizonDoc.includes(region)) {
				gaps.push({ surface: 'compositor-menu-region', symbol: region, doc: 'packages/svelte-qml/docs/horizon.md' });
			}
		}
	}

	// 4. Bug reports index completeness (docs/bugs/20*.md)
	const bugsDir = join(REPO_ROOT, 'docs', 'bugs');
	if (existsSync(bugsDir)) {
		const entries = readdirSync(bugsDir).filter((f) => /^20.*\.md$/.test(f)).sort();
		for (const filename of entries) {
			if (!bugsReadme.includes(filename)) {
				gaps.push({ surface: 'bug-index', symbol: filename, doc: 'docs/bugs/README.md' });
			}
		}
	}

	return gaps;
}

function computeStructuralMetrics() {
	const horizonDir = join(COMPOSITOR_APP_ROOT, 'src');
	const svelteFiles = walkFiles(horizonDir, (f) => f.endsWith('.svelte'));
	let maxLoc = 0;
	let maxLocFile = '';
	for (const file of svelteFiles) {
		const loc = readFileSync(file, 'utf8').split('\n').length;
		if (loc > maxLoc) {
			maxLoc = loc;
			maxLocFile = file.replace(`${REPO_ROOT}/`, '');
		}
	}

	const fnNames = (file) => {
		const raw = readFileSync(file, 'utf8');
		const s = new Set();
		const re = /^\s*function\s+([a-zA-Z0-9_]+)\s*\(/gm;
		let m;
		while ((m = re.exec(raw)) !== null) s.add(m[1]);
		return s;
	};
	const stageFns = fnNames(join(horizonDir, 'components', 'Stage.svelte'));
	const groupFns = fnNames(join(horizonDir, 'components', 'GroupContent.svelte'));
	const dupFns = [...stageFns].filter((n) => groupFns.has(n)).sort();

	return {
		max_svelte_loc: maxLoc,
		max_svelte_file: maxLocFile,
		stage_group_dup_fns: dupFns.length
	};
}

async function runBuildCheckWithStderr() {
	const { spawnSync } = await import('node:child_process');
	const outDir = join(SVELTE_QML_ROOT, 'dist', 'horizon-verify-tmp');
	rmSync(outDir, { recursive: true, force: true });
	const t0 = Date.now();
	const res = spawnSync(process.execPath, ['build.mjs', '--web'], {
		cwd: SVELTE_QML_ROOT,
		env: { ...process.env, APP: '../../apps/compositor/src/App.svelte', OUT_DIR: 'dist/horizon-verify-tmp' },
		encoding: 'utf8'
	});
	const buildMs = Date.now() - t0;
	const combined = `${res.stdout || ''}\n${res.stderr || ''}`;
	const mWarn = combined.match(/(\d+)\s+warnings?/);
	const bundlePath = join(outDir, 'web.mjs');
	const bundleKb = existsSync(bundlePath) ? Number((statSync(bundlePath).size / 1024).toFixed(1)) : -1;
	rmSync(outDir, { recursive: true, force: true });
	return {
		ok: res.status === 0,
		build_ms: buildMs,
		bundle_kb: bundleKb,
		warnings: mWarn ? Number(mWarn[1]) : 0,
		log_lines: combined.trimEnd().split('\n').length,
		error: res.status === 0 ? null : combined.slice(-500)
	};
}

function checkAppQtLeaks() {
	const appsDir = join(REPO_ROOT, 'apps');
	const files = walkFiles(appsDir, (f) => /\.(svelte|js|mjs|ts)$/.test(f));
	const hits = [];
	const re = /\bQt\.|\bcreateQmlObject\b|\bShaderEffectSource\b|\bMultiEffect\b|\.layer\.(?:effect|enabled)\b/;
	for (const file of files) {
		const lines = readFileSync(file, 'utf8').split('\n');
		for (let i = 0; i < lines.length; i++) {
			const trimmed = lines[i].trim();
			if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*') || trimmed.startsWith('<!--')) {
				continue;
			}
			const m = re.exec(trimmed);
			if (m) {
				hits.push({
					file: file.replace(`${REPO_ROOT}/`, ''),
					line: i + 1,
					match: m[0],
					text: trimmed
				});
			}
		}
	}
	return hits;
}

function checkRuntimeAppCoupling() {
	const targets = [
		join(SVELTE_QML_ROOT, 'package.json'),
		join(SVELTE_QML_ROOT, 'build.mjs'),
		...walkFiles(join(SVELTE_QML_ROOT, 'src'), (f) => /\.(svelte|js|mjs|ts)$/.test(f))
	];
	const hits = [];
	const re = /@turtle\/compositor-app\b|apps\/compositor|horizon-formula-devtools/;
	for (const file of targets) {
		if (!existsSync(file)) continue;
		const lines = readFileSync(file, 'utf8').split('\n');
		for (let i = 0; i < lines.length; i++) {
			const trimmed = lines[i].trim();
			if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) continue;
			const m = re.exec(trimmed);
			if (m) {
				hits.push({
					file: file.replace(`${REPO_ROOT}/`, ''),
					line: i + 1,
					match: m[0],
					text: trimmed
				});
			}
		}
	}
	return hits;
}

const { scanHorizonSvelteDiagnostics } = await import(
	pathToFileURL(join(REPO_ROOT, 'scripts/lib/horizon-svelte-diagnostics.mjs')).href
);

const budgets = JSON.parse(readFileSync(BUDGETS_PATH, 'utf8'));
const t0 = Date.now();

const svelteDiag = await scanHorizonSvelteDiagnostics({ repoRoot: REPO_ROOT });
const uiBarrels = checkHorizonUiBarrelImports();
const appQtLeaks = checkAppQtLeaks();
const runtimeAppCoupling = checkRuntimeAppCoupling();
const platform = checkPlatformParity();
const v4 = checkV4BannedCalls();
const staleDocs = checkStaleDocLinks();
const docCoverage = checkDocCoverage();
const structural = computeStructuralMetrics();
const buildInfo = withBuild ? await runBuildCheckWithStderr() : null;

const violations = [];
const checkBudget = (metric, actual, maxKey, detail = '') => {
	const limit = budgets[maxKey];
	if (typeof limit === 'number' && actual > limit) {
		violations.push({ metric, actual, limit, budget: maxKey, detail });
	}
};

checkBudget('horizon_ui_barrel_imports', uiBarrels.length, 'max_horizon_ui_barrel_imports');
checkBudget('app_qt_leaks', appQtLeaks.length, 'max_app_qt_leaks');
checkBudget('runtime_app_coupling', runtimeAppCoupling.length, 'max_runtime_app_coupling');
checkBudget('platform_export_diff', platform.diff_count, 'max_platform_export_diff');
checkBudget('v4_banned_calls', v4.hits.length, 'max_v4_banned_calls');
checkBudget('stale_doc_links', staleDocs.length, 'max_stale_doc_links');
checkBudget('doc_coverage_gaps', docCoverage.length, 'max_doc_coverage_gaps');
checkBudget('max_svelte_loc', structural.max_svelte_loc, 'max_svelte_loc');
checkBudget('stage_group_dup_fns', structural.stage_group_dup_fns, 'max_stage_group_dup_fns');
checkBudget('horizon_a11y_warnings', svelteDiag.a11y, 'max_horizon_a11y_warnings');
if (buildInfo) {
	if (!buildInfo.ok) {
		violations.push({ metric: 'horizon_build', actual: 'failed', limit: 'pass', budget: 'build', detail: buildInfo.error });
	} else {
		checkBudget('horizon_bundle_kb', buildInfo.bundle_kb, 'max_horizon_bundle_kb');
		checkBudget('horizon_svelte_warnings', buildInfo.warnings, 'max_horizon_svelte_warnings');
	}
}

const elapsedMs = Date.now() - t0;
const report = {
	ok: violations.length === 0,
	elapsed_ms: elapsedMs,
	metrics: {
		horizon_ui_barrel_imports: uiBarrels.length,
		app_qt_leaks: appQtLeaks.length,
		runtime_app_coupling: runtimeAppCoupling.length,
		platform_export_diff: platform.diff_count,
		v4_banned_calls: v4.hits.length,
		stale_doc_links: staleDocs.length,
		doc_coverage_gaps: docCoverage.length,
		max_svelte_loc: structural.max_svelte_loc,
		max_svelte_file: structural.max_svelte_file,
		stage_group_dup_fns: structural.stage_group_dup_fns,
		horizon_a11y_warnings: svelteDiag.a11y,
		horizon_svelte_compile_warnings: svelteDiag.total,
		...(buildInfo
			? {
					horizon_build_ms: buildInfo.build_ms,
					horizon_bundle_kb: buildInfo.bundle_kb,
					horizon_svelte_warnings: buildInfo.warnings,
					horizon_build_log_lines: buildInfo.log_lines
				}
			: {})
	},
	details: {
		uiBarrels,
		appQtLeaks,
		runtimeAppCoupling,
		platform,
		v4_hits: v4.hits,
		v4_parse_errors: v4.parseErrors,
		staleDocs,
		docCoverage,
		horizonSvelteDiagnostics: svelteDiag.diagnostics.filter((d) => d.kind === 'a11y').slice(0, 12)
	},
	violations
};

if (asJson) {
	console.log(JSON.stringify(report, null, 2));
} else {
	const status = report.ok ? 'PASS' : 'FAIL';
	console.log(`verify-static: ${status} (${elapsedMs}ms)`);
	console.log(
		`  ui_barrels=${uiBarrels.length}/${budgets.max_horizon_ui_barrel_imports} ` +
			`app_qt_leaks=${appQtLeaks.length}/${budgets.max_app_qt_leaks} ` +
			`runtime_coupling=${runtimeAppCoupling.length}/${budgets.max_runtime_app_coupling} ` +
			`platform_diff=${platform.diff_count}/${budgets.max_platform_export_diff} ` +
			`v4_banned=${v4.hits.length}/${budgets.max_v4_banned_calls} ` +
			`stale_docs=${staleDocs.length}/${budgets.max_stale_doc_links} ` +
			`doc_gaps=${docCoverage.length}/${budgets.max_doc_coverage_gaps}`
	);
	console.log(
		`  max_svelte_loc=${structural.max_svelte_loc}/${budgets.max_svelte_loc} (${structural.max_svelte_file}) ` +
			`stage_group_dup_fns=${structural.stage_group_dup_fns}/${budgets.max_stage_group_dup_fns} ` +
			`horizon_a11y=${svelteDiag.a11y}/${budgets.max_horizon_a11y_warnings}`
	);
	if (buildInfo) {
		console.log(
			`  build_ms=${buildInfo.build_ms} bundle_kb=${buildInfo.bundle_kb}/${budgets.max_horizon_bundle_kb} ` +
				`warnings=${buildInfo.warnings}/${budgets.max_horizon_svelte_warnings} log_lines=${buildInfo.log_lines}`
		);
	}
	if (uiBarrels.length) {
		console.log('  UI barrel imports:');
		for (const h of uiBarrels) console.log(`    - ${h.file}:${h.line} ${h.text}`);
	}
	if (appQtLeaks.length) {
		console.log('  Raw Qt/QML leaks in apps/:');
		for (const h of appQtLeaks) console.log(`    - ${h.file}:${h.line} [${h.match}] ${h.text}`);
	}
	if (runtimeAppCoupling.length) {
		console.log('  Runtime-to-app coupling in packages/svelte-qml:');
		for (const h of runtimeAppCoupling) console.log(`    - ${h.file}:${h.line} [${h.match}] ${h.text}`);
	}
	if (platform.diff_count) {
		if (platform.missing_in_web.length) console.log(`  #platform missing in web: ${platform.missing_in_web.join(', ')}`);
		if (platform.missing_in_qml.length) console.log(`  #platform missing in qml: ${platform.missing_in_qml.join(', ')}`);
	}
	if (v4.hits.length) {
		console.log('  Qt V4 banned calls:');
		for (const h of v4.hits) console.log(`    - ${h.file}:${h.line} ${h.api}`);
	}
	if (staleDocs.length) {
		console.log('  Stale doc paths:');
		for (const s of staleDocs) console.log(`    - ${s.doc}:${s.line ?? '?'} -> ${s.ref}`);
	}
	if (docCoverage.length) {
		console.log('  Doc coverage gaps:');
		for (const g of docCoverage) console.log(`    - [${g.surface}] ${g.symbol} missing from ${g.doc}`);
	}
	if (v4.parseErrors.length) {
		console.log(`  Note: ${v4.parseErrors.length} file(s) skipped by AST parse`);
	}
}

process.exit(report.ok ? 0 : 1);
