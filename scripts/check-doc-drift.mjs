#!/usr/bin/env node
// Detects documentation drift between changed source surfaces and their owning docs.
// Pure analyzer exported as `analyzeDocDrift(files)` for unit tests.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const DOC_DRIFT_RULES = [
	{
		id: 'ui-and-tw-runtime',
		label: 'UI primitives / Tailwind lowering / contributions runtime',
		match: (f) =>
			/^packages\/svelte-qml\/src\/ui\//.test(f) ||
			f === 'packages/svelte-qml/src/tw.js' ||
			f === 'packages/svelte-qml/src/web-classes.js' ||
			f === 'packages/svelte-qml/src/contributions.js',
		docs: ['packages/svelte-qml/docs/ui.md', 'docs/adr/', 'docs/bugs/']
	},
	{
		id: 'platform-parity',
		label: '#platform runtime contract',
		match: (f) =>
			f === 'packages/svelte-qml/src/platform.js' ||
			f === 'packages/svelte-qml/src/platform-web.js',
		docs: ['packages/svelte-qml/docs/horizon.md', 'packages/svelte-qml/docs/ui.md', 'docs/bugs/']
	},
	{
		id: 'compositor-contributions-and-schema',
		label: 'Compositor contributions / settings schema',
		match: (f) =>
			/^apps\/compositor\/src\/contributions\//.test(f) ||
			f === 'apps/compositor/src/settings/settings-schema.js',
		docs: ['packages/svelte-qml/docs/horizon.md']
	},
	{
		id: 'static-ratchets',
		label: 'Static verification / budgets',
		match: (f) =>
			f === 'packages/svelte-qml/scripts/verify-static.mjs' || f === '.agent/budgets.json',
		docs: ['packages/svelte-qml/docs/horizon.md', 'README.md']
	},
	{
		id: 'workspace-manifests',
		label: 'Workspace package manifests',
		match: (f) => /^(?:packages|apps)\/[^/]+\/package\.json$/.test(f),
		docs: ['README.md', 'AGENTS.md']
	}
];

function docSatisfied(files, targets) {
	return files.some((file) =>
		targets.some((target) => (target.endsWith('/') ? file.startsWith(target) : file === target))
	);
}

export function analyzeDocDrift(files) {
	const normalized = [...new Set(files.map((f) => String(f || '').trim().replace(/\\/g, '/')).filter(Boolean))];
	const drift = [];
	for (const rule of DOC_DRIFT_RULES) {
		const matched = normalized.filter((f) => rule.match(f));
		if (matched.length === 0) continue;
		if (!docSatisfied(normalized, rule.docs)) {
			drift.push({
				id: rule.id,
				label: rule.label,
				files: matched,
				expectedDocs: rule.docs.slice()
			});
		}
	}
	return { ok: drift.length === 0, drift };
}

function getChangedFiles(args) {
	const filesFlag = args.indexOf('--files');
	if (filesFlag !== -1 && args[filesFlag + 1] !== undefined) {
		return args[filesFlag + 1].split(',').map((s) => s.trim()).filter(Boolean);
	}
	const baseFlag = args.indexOf('--base');
	if (baseFlag !== -1 && args[baseFlag + 1]) {
		const ref = args[baseFlag + 1];
		const out = execFileSync('git', ['diff', '--name-only', '--diff-filter=ACMRD', ref], {
			encoding: 'utf8'
		});
		return out.split('\n').filter(Boolean);
	}
	const out = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMRD'], {
		encoding: 'utf8'
	});
	return out.split('\n').filter(Boolean);
}

function main() {
	const args = process.argv.slice(2);
	const strict = args.includes('--strict');
	const asJson = args.includes('--json');
	const files = getChangedFiles(args);
	const result = analyzeDocDrift(files);

	if (asJson) {
		console.log(JSON.stringify(result, null, 2));
	} else if (result.ok) {
		console.log(`doc-drift: ok (${files.length} changed file(s))`);
	} else {
		const level = strict && process.env.DOCS_OK !== '1' ? 'FAIL' : 'WARN';
		console.log(`doc-drift: ${level} (${result.drift.length} surface(s) changed without owning docs)`);
		for (const item of result.drift) {
			console.log(`  - ${item.label}: ${item.files.join(', ')}`);
			console.log(`    expected doc update: ${item.expectedDocs.join(' | ')}`);
		}
		if (strict && process.env.DOCS_OK !== '1') {
			console.log('  (set DOCS_OK=1 if this change is internal and needs no doc update)');
		}
	}

	if (!result.ok && strict && process.env.DOCS_OK !== '1') {
		process.exit(1);
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main();
}
