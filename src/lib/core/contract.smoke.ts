// Smoke checks for the fixture + geometry contract (docs/artifacts/horizon-contract).
// Pure: reads fixture JSON and verifies the shared solver stays deterministic.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
	CONTRACT_VERSION,
	LAYER_STACK,
	LAYOUT_TOKENS,
	computeFixtureGeometry,
	resolveFixtureMotion,
	type HorizonFixture
} from './contract.ts';

const root = join(import.meta.dirname, '../../..');
const fixturesDir = join(root, 'docs/artifacts/horizon-contract/fixtures');
const files = readdirSync(fixturesDir).filter((f) => f.endsWith('.json')).sort();

let checked = 0;
for (const file of files) {
	const fx = JSON.parse(readFileSync(join(fixturesDir, file), 'utf8')) as HorizonFixture;
	if (fx.version !== CONTRACT_VERSION) throw new Error(`${file}: version mismatch`);
	const a = computeFixtureGeometry(fx);
	const b = computeFixtureGeometry(fx);
	if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${file}: non-deterministic geometry`);

	if (a.panes.length !== fx.regions.paneIds.length) {
		throw new Error(`${file}: pane count ${a.panes.length} != regions ${fx.regions.paneIds.length}`);
	}
	for (const id of fx.regions.paneIds) {
		if (!a.panes.some((p) => p.id === id)) throw new Error(`${file}: missing pane ${id}`);
	}
	for (const p of a.panes) {
		if (p.w < 0 || p.h < 0) throw new Error(`${file}: negative pane rect ${p.id}`);
	}
	for (const c of a.content) {
		if (c.w < 0 || c.h < 0) throw new Error(`${file}: negative content rect ${c.paneId}`);
		if (c.x < 0 || c.y < 0) throw new Error(`${file}: content outside stage ${c.paneId}`);
	}
	if (fx.sequence && fx.sequence.length > 0) {
		const kfs = fx.keyframes ?? [];
		const lastKf = Math.max(...kfs);
		const maxAt = Math.max(...fx.sequence.map((e) => e.atMs));
		if (lastKf < maxAt) throw new Error(`${file}: keyframes do not reach last action (${lastKf} < ${maxAt})`);
	}
	const m = resolveFixtureMotion(fx.motion);
	if (fx.motion.preset === 'instant' && (m.tabDurMs !== 0 || m.reflowMode !== 'instant')) {
		throw new Error(`${file}: instant preset must zero motion`);
	}
	checked++;
}

// Layer z-order must be strictly increasing in stack order.
let lastZ = -1;
for (const layer of LAYER_STACK) {
	if (layer.z <= lastZ) throw new Error(`layer z-order regression at ${layer.id}`);
	lastZ = layer.z;
}
if (LAYOUT_TOKENS.radiusLayer2 !== LAYOUT_TOKENS.radius + LAYOUT_TOKENS.pad) {
	throw new Error('radiusLayer2 must equal radius + pad');
}
if (LAYOUT_TOKENS.radiusLayer1 !== LAYOUT_TOKENS.radius + 2 * LAYOUT_TOKENS.pad) {
	throw new Error('radiusLayer1 must equal radius + 2*pad');
}

console.log(`[contract.smoke] ok (${checked} fixtures)`);
