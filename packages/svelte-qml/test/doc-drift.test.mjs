import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { analyzeDocDrift } from '../../../scripts/check-doc-drift.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..', '..');

test('analyzeDocDrift passes when no mapped surface changed or owning doc is included', () => {
	assert.deepEqual(analyzeDocDrift(['apps/compositor/src/App.svelte']), { ok: true, drift: [] });
	assert.deepEqual(
		analyzeDocDrift([
			'packages/svelte-qml/src/ui/Button.svelte',
			'packages/svelte-qml/docs/ui.md'
		]),
		{ ok: true, drift: [] }
	);
	assert.deepEqual(
		analyzeDocDrift([
			'packages/svelte-qml/src/tw.js',
			'docs/bugs/2026-12-31-example.md'
		]),
		{ ok: true, drift: [] }
	);
	assert.deepEqual(
		analyzeDocDrift([
			'apps/compositor/src/contributions/pane-menu.js',
			'packages/svelte-qml/docs/horizon.md'
		]),
		{ ok: true, drift: [] }
	);
});

test('analyzeDocDrift flags mapped surfaces missing their owning docs', () => {
	const res = analyzeDocDrift([
		'packages/svelte-qml/src/ui/Button.svelte',
		'packages/svelte-qml/src/tw.js',
		'packages/svelte-qml/src/contributions.js',
		'packages/svelte-qml/src/platform.js',
		'apps/compositor/src/contributions/pane-menu.js',
		'.agent/budgets.json',
		'packages/svelte-qml/package.json'
	]);
	assert.equal(res.ok, false);
	assert.deepEqual(
		res.drift.map((d) => d.id),
		[
			'ui-and-tw-runtime',
			'platform-parity',
			'compositor-contributions-and-schema',
			'static-ratchets',
			'workspace-manifests'
		]
	);
});

test('verify-static --json reports zero stale doc links and zero doc coverage gaps', () => {
	const res = spawnSync(
		process.execPath,
		[resolve(REPO_ROOT, 'packages/svelte-qml/scripts/verify-static.mjs'), '--json'],
		{ cwd: REPO_ROOT, encoding: 'utf8' }
	);
	assert.equal(res.status, 0, res.stdout + res.stderr);
	const report = JSON.parse(res.stdout);
	assert.equal(report.ok, true);
	assert.equal(report.metrics.stale_doc_links, 0);
	assert.equal(report.metrics.doc_coverage_gaps, 0);
	assert.equal(report.metrics.runtime_app_coupling, 0);
	assert.ok(typeof report.metrics.horizon_a11y_warnings === 'number');
	assert.ok(report.metrics.horizon_a11y_warnings <= 23);
});
