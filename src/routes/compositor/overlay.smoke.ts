/**
 * Persistent pin overlay & coalesced resize ops smoke (ADR-0011).
 * Auto-run by scripts/run-unit-smokes.mjs.
 */
import assert from 'node:assert/strict';
import { createGraphClient } from './graph.ts';
import {
	activateOverlayTab,
	pinSurface,
	resizeSplit,
	seedDemoGraph,
	setOverlayChassis,
	setOverlayDockWidth,
	switchSpace,
	unpinSurface
} from './ops.ts';
import {
	OVERLAY_DOCK_MAX_WIDTH,
	OVERLAY_DOCK_MIN_WIDTH,
	projectLayout,
	projectOverlay,
	projectViewsDeep
} from './project.ts';

const g = createGraphClient();
await seedDemoGraph(g);

// 1. pinSurface commits in 1 atomic op and moves surface into overlay:pin
const beforePinOps = Number(await g.opCount());
const ov1 = await pinSurface(g, {
	spaceId: 'main',
	paneId: 'pane:p1',
	surfaceId: 'surface:editor'
});
const afterPinOps = Number(await g.opCount());
assert.equal(afterPinOps - beforePinOps, 1, 'pinSurface must be 1 atomic op');
assert.equal(ov1.open, true);
assert.equal(ov1.chassis, 'modal');
assert.deepEqual(ov1.tabs, ['surface:editor']);
assert.equal(ov1.activeTab, 'surface:editor');
assert.deepEqual(g.view('pane:p1')?.tabs, ['surface:files']);

// Pinned view stays discoverable in projectViewsDeep
assert.ok(projectViewsDeep(g, 'main').some((v) => v.id === 'surface:editor'));

// Pin the last tab in pane:p1 — collapses pane:p1 & split:s1 in 1 atomic op
const beforeCollapseOps = Number(await g.opCount());
await pinSurface(g, {
	spaceId: 'main',
	paneId: 'pane:p1',
	surfaceId: 'surface:files'
});
assert.equal(Number(await g.opCount()) - beforeCollapseOps, 1, 'collapsing pin must be 1 op');
assert.equal(g.view('pane:p1')?.archived, true);
assert.equal(g.view('split:s1')?.archived, true);
assert.equal(g.view('space:main')?.root, 'pane:p2');

// Switch active tab in overlay
await activateOverlayTab(g, { surfaceId: 'surface:editor' });
assert.equal(projectOverlay(g)?.activeTab, 'surface:editor');

// 2. Switching spaces carries overlay intact
await switchSpace(g, 'ops');
const carried = projectOverlay(g);
assert.ok(carried);
assert.equal(carried.open, true);
assert.deepEqual(carried.tabs, ['surface:editor', 'surface:files']);

// 3. unpinSurface lands carried tab into space:ops in 1 atomic op
const beforeUnpinOps = Number(await g.opCount());
const landed = await unpinSurface(g, {
	spaceId: 'ops',
	surfaceId: 'surface:editor'
});
assert.equal(Number(await g.opCount()) - beforeUnpinOps, 1, 'unpinSurface must be 1 op');
assert.equal(landed.paneId, 'pane:p3');
assert.ok((g.view('pane:p3')?.tabs as string[]).includes('surface:editor'));
assert.equal(landed.overlay.open, true);

// Unpin last tab closes overlay automatically
const finalUnpin = await unpinSurface(g, {
	spaceId: 'ops',
	surfaceId: 'surface:files'
});
assert.equal(finalUnpin.overlay.tabs.length, 0);
assert.equal(finalUnpin.overlay.open, false);

// 4. Chassis swap & dockWidth clamping
await setOverlayChassis(g, { chassis: 'dock' });
assert.equal(projectOverlay(g)?.chassis, 'dock');
await setOverlayChassis(g, { chassis: 'modal' });
assert.equal(projectOverlay(g)?.chassis, 'modal');

assert.equal(await setOverlayDockWidth(g, { dockWidth: 100 }), OVERLAY_DOCK_MIN_WIDTH);
assert.equal(await setOverlayDockWidth(g, { dockWidth: 999 }), OVERLAY_DOCK_MAX_WIDTH);
assert.equal(await setOverlayDockWidth(g, { dockWidth: 420 }), 420);

// 5. Coalesced resizeSplit commits in 1 atomic op
const g2 = createGraphClient();
await seedDemoGraph(g2);
const beforeResizeOps = Number(await g2.opCount());
await resizeSplit(g2, { splitId: 'split:s1', splitPoints: [0.35] });
assert.equal(Number(await g2.opCount()) - beforeResizeOps, 1, 'resizeSplit must be 1 op');
const layout2 = projectLayout(g2, 'main');
assert.ok(layout2?.root && 'splitPoints' in layout2.root);
assert.deepEqual(layout2.root.splitPoints, [0.35]);

console.log('overlay smoke: ok');

