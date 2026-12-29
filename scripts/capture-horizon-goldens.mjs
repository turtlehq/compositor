#!/usr/bin/env bun
/**
 * Capture / verify the golden reference set for the Horizon fixture harness.
 *
 *   bun scripts/capture-horizon-goldens.mjs          # write goldens
 *   bun scripts/capture-horizon-goldens.mjs --check  # verify no drift
 *
 * Outputs under docs/artifacts/horizon-contract/golden:
 *   rest/<fixture>.png              rest state screenshots (non-motion fixtures)
 *   rest/root-split-3pane-guides.png  guides overlay reference
 *   keyframes/<fixture>-t<ms>.png   motion sequence keyframes
 *   geometry/<fixture>.dump.json    live harness dump (rects, tokens, z-order, states)
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mockPath = join(root, 'docs/artifacts/flat-layout-motion_mockup.html');
const contractDir = join(root, 'docs/artifacts/horizon-contract');
const fixturesDir = join(contractDir, 'fixtures');
const goldenDir = join(contractDir, 'golden');
const check = process.argv.includes('--check');

const fixtures = readdirSync(fixturesDir)
	.filter((f) => f.endsWith('.json'))
	.sort()
	.map((f) => JSON.parse(readFileSync(join(fixturesDir, f), 'utf8')));

for (const sub of ['rest', 'keyframes', 'geometry']) {
	mkdirSync(join(goldenDir, sub), { recursive: true });
}

const issues = [];
function writeOrCheck(relPath, data) {
	const path = join(goldenDir, relPath);
	if (check) {
		if (!existsSync(path)) {
			issues.push(`missing golden: ${relPath}`);
			return;
		}
		const prev = readFileSync(path);
		const next = Buffer.isBuffer(data) ? data : Buffer.from(data);
		if (Buffer.isBuffer(data)) {
			if (!prev.equals(next)) issues.push(`pixel drift: ${relPath}`);
		} else {
			const prevObj = JSON.parse(prev.toString('utf8'));
			const nextObj = JSON.parse(next.toString('utf8'));
			const diffs = [];
			diffNumbers(prevObj, nextObj, relPath.replace('geometry/', ''), diffs, 0.01);
			if (diffs.length > 0) issues.push(`geometry drift in ${relPath}: ${diffs.slice(0, 5).join('; ')}`);
		}
		return;
	}
	writeFileSync(path, data);
}

function diffNumbers(a, b, path, out, tol) {
	if (typeof a === 'number' && typeof b === 'number') {
		if (Math.abs(a - b) > tol) out.push(`${path}: ${a} != ${b}`);
		return;
	}
	if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
		if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${path}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
		return;
	}
	const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
	for (const k of keys) diffNumbers(a[k], b[k], `${path}.${k}`, out, tol);
}

/** Compare live mock solved pane rects against the pure core contract geometry. */
function compareContractGeometry(fixture, dump) {
	const expectedPath = join(goldenDir, 'geometry', `${fixture.fixture}.expected.json`);
	if (!existsSync(expectedPath)) return ['missing expected geometry (run build-horizon-fixtures.mjs)'];
	const expected = JSON.parse(readFileSync(expectedPath, 'utf8'));
	const out = [];
	for (const ep of expected.geometry.panes) {
		const live = dump.geometry.panes.find((p) => p.id === ep.id);
		if (!live) {
			out.push(`pane ${ep.id} missing in live dump`);
			continue;
		}
		for (const k of ['x', 'y', 'w', 'h']) {
			if (Math.abs(live.solved[k] - ep[k]) > 0.6) {
				out.push(`pane ${ep.id}.${k}: contract ${ep[k]} vs mock ${live.solved[k]}`);
			}
		}
	}
	for (const ec of expected.geometry.content) {
		const live = dump.geometry.content.find((c) => c.paneId === ec.paneId);
		if (!live) {
			out.push(`content ${ec.paneId} missing in live dump`);
			continue;
		}
		for (const k of ['x', 'y', 'w', 'h']) {
			if (Math.abs(live.solved[k] - ec[k]) > 1.6) {
				out.push(`content ${ec.paneId}.${k}: contract ${ec[k]} vs mock ${live.solved[k]}`);
			}
		}
	}
	return out;
}

const browser = await chromium.launch();
const mockUrl = pathToFileURL(mockPath).href;
let shots = 0;

async function openFixture(fixture, { t = 0, guides = false } = {}) {
	const page = await browser.newPage({
		viewport: { width: fixture.viewport.w, height: fixture.viewport.h },
		deviceScaleFactor: 1
	});
	const errors = [];
	page.on('pageerror', (e) => errors.push(String(e)));
	const params = new URLSearchParams({ fixture: fixture.fixture, chrome: '0' });
	if (guides) params.set('guides', '1');
	if (t > 0) params.set('t', String(t));
	await page.goto(`${mockUrl}?${params.toString()}`);
	await page.waitForFunction(() => window.__horizonHarness && window.__horizonHarness.ready === true, null, {
		timeout: 15000
	});
	return { page, errors };
}

for (const fixture of fixtures) {
	const isMotion = Array.isArray(fixture.sequence) && fixture.sequence.length > 0;
	const { page, errors } = await openFixture(fixture);
	const dump = await page.evaluate(() => window.__horizonHarness.dumpGeometry());
	writeOrCheck(`geometry/${fixture.fixture}.dump.json`, JSON.stringify(dump, null, '\t') + '\n');

	const geomIssues = compareContractGeometry(fixture, dump);
	for (const gi of geomIssues) issues.push(`[contract] ${fixture.fixture}: ${gi}`);

	if (!isMotion) {
		const png = await page.screenshot({ type: 'png' });
		writeOrCheck(`rest/${fixture.fixture}.png`, png);
		shots++;
		await page.close();

		if (fixture.fixture === 'root-split-3pane') {
			const g = await openFixture(fixture, { guides: true });
			const gp = await g.page.screenshot({ type: 'png' });
			writeOrCheck('rest/root-split-3pane-guides.png', gp);
			shots++;
			await g.page.close();
		}
		continue;
	}

	// Motion fixture: capture each keyframe from a fresh deterministic replay.
	for (const kf of fixture.keyframes || []) {
		const shot = kf === 0 ? { page, errors } : await openFixture(fixture, { t: kf });
		const state = await shot.page.evaluate(() => window.__horizonHarness.getState());
		const seqLen = (fixture.sequence || []).length;
		if (kf === Math.max(...(fixture.keyframes || [0])) && state.actionsFired !== seqLen) {
			issues.push(`[motion] ${fixture.fixture}: only ${state.actionsFired}/${seqLen} actions fired by t=${kf}`);
		}
		const png = await shot.page.screenshot({ type: 'png' });
		writeOrCheck(`keyframes/${fixture.fixture}-t${kf}.png`, png);
		shots++;
		if (shot.page !== page) await shot.page.close();
	}
	await page.close();
	if (errors.length > 0) issues.push(`[pageerror] ${fixture.fixture}: ${errors.join(' | ')}`);
}

await browser.close();

if (issues.length > 0) {
	console.error(`[goldens] ${check ? 'DRIFT' : 'issues'} (${issues.length}):`);
	for (const i of issues) console.error('  - ' + i);
	process.exit(1);
}
console.error(`[goldens] ok (${fixtures.length} fixtures, ${shots} screenshots${check ? ', verified' : ' written'})`);
