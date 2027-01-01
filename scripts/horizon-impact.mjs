#!/usr/bin/env node
/**
 * Derived provenance / impact graph CLI for Horizon Stage.
 *
 * Dynamically derives edges from live files (zero hand-curated graph):
 *   - ES static imports & reverse importers
 *   - Qt/web parity twins
 *   - Prior bug lessons from `docs/bugs/README.md` + `docs/bugs/*.md`
 *   - Governing ADRs & design contracts (`docs/adr/`, `svelte-qml/docs/artifacts/`, `DESIGN.md`)
 *   - Targeted unit, QML stage (`just horizon-fast`), and Playwright (`--grep`) gates
 *
 * Usage:
 *   node scripts/horizon-impact.mjs <file-or-topic> [--json]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HORIZON_DIR = join(REPO_ROOT, 'apps', 'compositor', 'src');
const SQ_SRC_DIR = join(REPO_ROOT, 'packages', 'svelte-qml', 'src');
const CORE_DIR = join(REPO_ROOT, 'packages', 'compositor-core', 'src');

const rawArgs = process.argv.slice(2);
const asJson = rawArgs.includes('--json');
const query = rawArgs.filter((a) => !a.startsWith('--')).join(' ').trim();

if (!query || rawArgs.includes('--help') || rawArgs.includes('-h')) {
	console.log(`Usage: horizon-impact.mjs <file-or-topic> [--json]

Examples:
  just impact palette.js
  just impact GlassPlate.svelte
  just impact Stage.svelte
  just impact toolbar`);
	process.exit(query ? 0 : 1);
}

const PARITY_TWINS = [
	['packages/svelte-qml/src/platform.js', 'packages/svelte-qml/src/platform-web.js'],
	['packages/svelte-qml/src/renderer.js', 'packages/svelte-qml/src/renderer-web.js'],
	['packages/svelte-qml/src/css-vars.js', 'packages/svelte-qml/src/web-classes.js'],
	['packages/svelte-qml/src/theme/system.js', 'packages/svelte-qml/src/theme/system-web.js'],
	['apps/compositor/src/devtools/formula-devtools-qml.js', 'apps/compositor/src/devtools/formula-devtools-web.js'],
	['apps/compositor/src/components/Stage.svelte', 'apps/compositor/src/components/GroupContent.svelte']
];

const TOPIC_EXPANSIONS = {
	glass: ['glass', 'backdrop', 'blur', 'wallpaper', 'light-glass', 'palette', 'solid-light'],
	toolbar: ['toolbar', 'toolbars', 'chrome', 'viewtoolbar'],
	sidebar: ['sidebar', 'sidebars', 'viewsidebar', 'rail', 'navigator'],
	tab: ['tab', 'tabs', 'tabbar', 'pill', 'overflow', 'flip'],
	group: ['group', 'grouping', 'nested', 'adr-0020', 'super+g'],
	pin: ['pin', 'morph', 'dock', 'overlay'],
	keys: ['keys', 'shortcut', 'chord', 'option', 'alt', 'forwardto'],
	palette: ['palette', 'tokens', 'css-vars', 'web-classes', 'scheme', 'light', 'dark', 'wallpaper']
};

function walk(dir, pred, out = []) {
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
		if (st.isDirectory()) walk(full, pred, out);
		else if (pred(full)) out.push(full);
	}
	return out;
}

const sourceFiles = [
	...walk(HORIZON_DIR, (f) => /\.(svelte|js|mjs)$/.test(f)),
	...walk(SQ_SRC_DIR, (f) => /\.(svelte|js|mjs)$/.test(f) && !f.includes('/vendor/')),
	...walk(CORE_DIR, (f) => /\.ts$/.test(f) && !f.includes('.smoke.'))
];

const relOf = (abs) => relative(REPO_ROOT, abs);
const relSet = new Set(sourceFiles.map(relOf));

function resolveImportSpec(fromAbs, spec) {
	if (spec === '#platform') return ['packages/svelte-qml/src/platform.js', 'packages/svelte-qml/src/platform-web.js'];
	if (spec === '#horizon-formula-devtools') {
		return ['apps/compositor/src/devtools/formula-devtools-qml.js', 'apps/compositor/src/devtools/formula-devtools-web.js'];
	}
	if (spec === '@turtle.tech/compositor') return ['packages/compositor-core/src/index.ts'];
	if (spec.startsWith('@turtle/svelte-qml/')) {
		const r = `packages/svelte-qml/src/${spec.slice('@turtle/svelte-qml/'.length)}`;
		return relSet.has(r) ? [r] : [];
	}
	if (!spec.startsWith('.')) return [];
	const base = resolve(dirname(fromAbs), spec);
	for (const cand of [base, `${base}.js`, `${base}.ts`, `${base}.svelte`, join(base, 'index.js'), join(base, 'index.ts')]) {
		const r = relOf(cand);
		if (relSet.has(r)) return [r];
	}
	return [];
}

function buildImportGraph() {
	const imports = new Map();
	const importedBy = new Map();
	const re = /\bfrom\s+['"]([^'"]+)['"]/g;
	for (const abs of sourceFiles) {
		const rel = relOf(abs);
		const text = readFileSync(abs, 'utf8');
		const outs = new Set();
		let m;
		while ((m = re.exec(text)) !== null) {
			for (const target of resolveImportSpec(abs, m[1])) {
				outs.add(target);
				if (!importedBy.has(target)) importedBy.set(target, new Set());
				importedBy.get(target).add(rel);
			}
		}
		imports.set(rel, [...outs].sort());
	}
	return { imports, importedBy };
}

function findTargetFile(q) {
	const norm = q.replace(/^\.\//, '');
	const lower = norm.toLowerCase();
	if (relSet.has(norm)) return norm;
	const exactBase = sourceFiles.map(relOf).find((r) => basename(r).toLowerCase() === lower);
	if (exactBase) return exactBase;
	const stemMatch = sourceFiles
		.map(relOf)
		.find((r) => basename(r, extname(r)).toLowerCase() === lower);
	if (stemMatch) return stemMatch;
	return null;
}

function buildKeywords(q, targetFile) {
	const set = new Set();
	const add = (tok) => {
		const t = tok.toLowerCase().trim();
		if (t.length >= 3) set.add(t);
	};
	add(q);
	if (targetFile) {
		const base = basename(targetFile);
		const stem = basename(targetFile, extname(targetFile));
		add(base);
		add(stem);
		for (const part of stem.replace(/([a-z])([A-Z])/g, '$1-$2').split(/[-_.]+/)) {
			add(part);
		}
		if (stem.toLowerCase().includes('glass')) for (const x of TOPIC_EXPANSIONS.glass) add(x);
		if (stem.toLowerCase().includes('palette') || stem.toLowerCase().includes('token')) {
			for (const x of TOPIC_EXPANSIONS.palette) add(x);
		}
		if (stem.toLowerCase().includes('toolbar') || stem.toLowerCase().includes('chrome')) {
			for (const x of TOPIC_EXPANSIONS.toolbar) add(x);
		}
		if (stem.toLowerCase().includes('sidebar')) for (const x of TOPIC_EXPANSIONS.sidebar) add(x);
		if (stem.toLowerCase().includes('tab')) for (const x of TOPIC_EXPANSIONS.tab) add(x);
		if (stem.toLowerCase().includes('group')) for (const x of TOPIC_EXPANSIONS.group) add(x);
		if (stem.toLowerCase().includes('pin')) for (const x of TOPIC_EXPANSIONS.pin) add(x);
		if (stem.toLowerCase().includes('key')) for (const x of TOPIC_EXPANSIONS.keys) add(x);
	} else {
		const ql = q.toLowerCase();
		for (const [k, vals] of Object.entries(TOPIC_EXPANSIONS)) {
			if (ql.includes(k)) for (const x of vals) add(x);
		}
		for (const part of ql.split(/[\s/_-]+/)) add(part);
	}
	// Drop overly generic words that match every file
	for (const stop of ['svelte', 'src', 'examples', 'horizon', 'index', 'controller', 'helpers', 'view', 'card', 'content', 'layout', 'js', 'mjs', 'ts']) {
		set.delete(stop);
	}
	return [...set];
}

function scoreText(text, targetFile, keywords) {
	const lower = text.toLowerCase();
	let score = 0;
	if (targetFile) {
		const base = basename(targetFile).toLowerCase();
		if (lower.includes(base)) score += 6;
	}
	for (const kw of keywords) {
		if (lower.includes(kw)) score += kw.length >= 6 ? 2 : 1;
	}
	return score;
}

function findTwins(targetFile) {
	if (!targetFile) return [];
	const out = new Set();
	for (const [a, b] of PARITY_TWINS) {
		if (a === targetFile) out.add(b);
		if (b === targetFile) out.add(a);
	}
	return [...out];
}

function findBugLessons(targetFile, keywords) {
	const readmePath = join(REPO_ROOT, 'docs', 'bugs', 'README.md');
	if (!existsSync(readmePath)) return [];
	const lines = readFileSync(readmePath, 'utf8').split('\n');
	const bugs = [];
	const rowRe = /^\|\s*(\d{4}-\d{2}-\d{2})\s*\|\s*\[([^\]]+)\]\(([^)]+)\)\s*\|\s*([^|]+)\|/;
	for (const line of lines) {
		const m = line.match(rowRe);
		if (!m) continue;
		const [, date, title, file, lesson] = m;
		const bugPath = join(REPO_ROOT, 'docs', 'bugs', file);
		const body = existsSync(bugPath) ? readFileSync(bugPath, 'utf8') : '';
		const score = scoreText(`${title} ${lesson} ${body}`, targetFile, keywords);
		if (score >= 3 || (targetFile && body.toLowerCase().includes(basename(targetFile).toLowerCase()))) {
			bugs.push({ date, file: `docs/bugs/${file}`, title: title.trim(), lesson: lesson.trim(), score });
		}
	}
	return bugs.sort((a, b) => b.score - a.score).slice(0, 6);
}

function findDocsAndAdrs(targetFile, keywords) {
	const docFiles = [
		join(REPO_ROOT, 'DESIGN.md'),
		...walk(join(REPO_ROOT, 'docs', 'adr'), (f) => /^\d{4}-.*\.md$/.test(basename(f))),
		...walk(join(REPO_ROOT, 'packages', 'svelte-qml', 'docs', 'artifacts'), (f) => /\.md$/.test(f))
	];
	const hits = [];
	for (const abs of docFiles) {
		if (!existsSync(abs)) continue;
		const rel = relOf(abs);
		const text = readFileSync(abs, 'utf8');
		const firstH1 = text.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? basename(rel);
		const score = scoreText(`${rel} ${firstH1} ${text.slice(0, 6000)}`, targetFile, keywords);
		if (score >= 3) {
			hits.push({ file: rel, title: firstH1, score });
		}
	}
	return hits.sort((a, b) => b.score - a.score).slice(0, 6);
}

function findTests(targetFile, keywords) {
	const testDir = join(REPO_ROOT, 'packages', 'svelte-qml', 'test');
	const unitTests = [];
	const targetBase = targetFile ? basename(targetFile) : null;
	for (const f of walk(testDir, (p) => /\.test\.mjs$/.test(p))) {
		const raw = readFileSync(f, 'utf8');
		const rel = relOf(f);
		const matchesImport = targetBase && raw.includes(targetBase);
		const score = matchesImport ? 10 : scoreText(`${rel} ${raw.slice(0, 2000)}`, targetFile, keywords);
		if (matchesImport || score >= 4) unitTests.push({ file: rel, score });
	}
	unitTests.sort((a, b) => b.score - a.score);

	const qmlPath = join(REPO_ROOT, 'packages', 'svelte-qml', 'test', 'qml', 'tst_horizon_stage.qml');
	const qmlTests = [];
	if (existsSync(qmlPath)) {
		const raw = readFileSync(qmlPath, 'utf8');
		const re = /function\s+(test_[a-zA-Z0-9_]+)\s*\(/g;
		let m;
		while ((m = re.exec(raw)) !== null) {
			const name = m[1];
			const score = scoreText(name.replace(/([a-z])([A-Z])/g, '$1 $2'), targetFile, keywords);
			if (score >= 2) qmlTests.push({ name, score });
		}
		qmlTests.sort((a, b) => b.score - a.score);
	}

	const e2ePath = join(REPO_ROOT, 'packages', 'svelte-qml', 'e2e', 'horizon-web.spec.ts');
	const e2eTests = [];
	if (existsSync(e2ePath)) {
		const raw = readFileSync(e2ePath, 'utf8');
		const re = /test\(\s*['"]([^'"]+)['"]/g;
		let m;
		while ((m = re.exec(raw)) !== null) {
			const title = m[1];
			const score = scoreText(title, targetFile, keywords);
			if (score >= 2) e2eTests.push({ title, score });
		}
		e2eTests.sort((a, b) => b.score - a.score);
	}

	return {
		unit: unitTests.slice(0, 6).map((u) => u.file),
		qml: qmlTests.slice(0, 6).map((t) => t.name),
		e2e: e2eTests.slice(0, 4).map((t) => t.title)
	};
}

const t0 = Date.now();
const targetFile = findTargetFile(query);
const keywords = buildKeywords(query, targetFile);
const { imports, importedBy } = buildImportGraph();
const twins = findTwins(targetFile);
const bugs = findBugLessons(targetFile, keywords);
const docs = findDocsAndAdrs(targetFile, keywords);
const tests = findTests(targetFile, keywords);
const elapsedMs = Date.now() - t0;

const payload = {
	query,
	resolved_file: targetFile,
	keywords,
	elapsed_ms: elapsedMs,
	parity_twins: twins,
	imports: targetFile ? imports.get(targetFile) ?? [] : [],
	imported_by: targetFile ? [...(importedBy.get(targetFile) ?? [])].sort() : [],
	bug_lessons: bugs.map(({ date, file, title, lesson }) => ({ date, file, title, lesson })),
	governing_docs: docs.map(({ file, title }) => ({ file, title })),
	tests
};

if (asJson) {
	console.log(JSON.stringify(payload, null, 2));
	process.exit(0);
}

console.log(`Impact: ${targetFile ?? query} (${elapsedMs}ms)`);
if (twins.length) console.log(`Parity twins: ${twins.join(', ')}`);
if (payload.imported_by.length) console.log(`Imported by (${payload.imported_by.length}): ${payload.imported_by.slice(0, 8).join(', ')}`);
if (payload.imports.length) console.log(`Imports (${payload.imports.length}): ${payload.imports.slice(0, 8).join(', ')}`);
if (payload.governing_docs.length) {
	console.log('Governing docs:');
	for (const d of payload.governing_docs) console.log(`  - ${d.file} (${d.title})`);
}
if (payload.bug_lessons.length) {
	console.log('Prior bug lessons:');
	for (const b of payload.bug_lessons) console.log(`  - ${b.file}: ${b.lesson}`);
}
console.log('Test gates:');
if (tests.unit.length) console.log(`  - unit: node --test ${tests.unit.map((f) => f.replace(/^packages\/svelte-qml\//, '')).join(' ')}`);
if (tests.qml.length) console.log(`  - qml:  just horizon-fast ${tests.qml.join(' ')}`);
if (tests.e2e.length) console.log(`  - web:  pnpm test:e2e:horizon --grep "${tests.e2e[0].split(' ').slice(0, 5).join(' ')}"`);
if (!tests.unit.length && !tests.qml.length && !tests.e2e.length) console.log('  - (no direct matches; run just verify-static)');
