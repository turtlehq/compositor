// ADR-0012 pure-core boundary & drop-hover smoke: `bun src/lib/core/core-boundary.smoke.ts`
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	applySplitRatio,
	clampSplitRatio,
	computeDropHover,
	computeLayoutRects,
	computeTabInsertSlot,
	equalizeSplitRatio,
	nudgeSplitRatio,
	pointerToSplitRatio,
	resolveEffectiveMotion,
	roundSplitRatio,
	splitBoundsForIndex,
	type SplitConfig,
	type TabGroupConfig
} from './index.ts';

const coreDir = dirname(fileURLToPath(import.meta.url));

/** Remove single-line and block comments while keeping string/code structure intact. */
function stripComments(source: string): string {
	return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
}

const forbiddenPatterns: { name: string; re: RegExp }[] = [
	{ name: "svelte import (single quote)", re: /from\s+'svelte/ },
	{ name: 'svelte import (double quote)', re: /from\s+"svelte/ },
	{ name: 'window global', re: /\bwindow\b/ },
	{ name: 'document global', re: /\bdocument\b/ },
	{ name: 'HTMLElement', re: /\bHTMLElement\b/ },
	{ name: 'CSS.escape', re: /CSS\.escape/ },
	{ name: 'SvelteMap', re: /\bSvelteMap\b/ },
	{ name: 'SvelteSet', re: /\bSvelteSet\b/ },
	{ name: 'requestAnimationFrame', re: /requestAnimationFrame/ },
	{ name: 'QV4-missing .at()', re: /\.at\(/ },
	{ name: 'QV4-missing .findLast()', re: /\.findLast\(/ },
	{ name: 'QV4-missing .flatMap()', re: /\.flatMap\(/ },
	{ name: 'QV4-missing structuredClone()', re: /\bstructuredClone\(/ }
];

const files = readdirSync(coreDir)
	.filter((f) => f.endsWith('.ts') && !f.endsWith('.smoke.ts'))
	.sort();
assert.ok(files.length >= 6, `expected core modules in src/lib/core, found ${files.length}`);

for (const file of files) {
	const raw = readFileSync(join(coreDir, file), 'utf8');
	const code = stripComments(raw);
	for (const { name, re } of forbiddenPatterns) {
		assert.ok(!re.test(code), `src/lib/core/${file} must not contain ${name}`);
	}
}

// Pure resolveEffectiveMotion (no window.matchMedia)
assert.equal(resolveEffectiveMotion('full', true), 'reduced');
assert.equal(resolveEffectiveMotion('full', false), 'full');
assert.equal(resolveEffectiveMotion('reduced', true), 'reduced');
assert.equal(resolveEffectiveMotion('none', true), 'none');

// Pure computeTabInsertSlot
const stripRect = { x: 10, y: 8, w: 300, h: 28 };
const tabRects = [
	{ x: 10, y: 8, w: 80, h: 28 },
	{ x: 94, y: 8, w: 80, h: 28 }
];

const slot0 = computeTabInsertSlot(30, stripRect, tabRects, 10);
assert.equal(slot0.tabIndex, 0);
assert.deepEqual(slot0.ghostRect, { x: 10, y: 8, w: 3, h: 28 }); // clamped to stripRect.x

const slot1 = computeTabInsertSlot(110, stripRect, tabRects, 10);
assert.equal(slot1.tabIndex, 1);
assert.deepEqual(slot1.ghostRect, { x: 92, y: 8, w: 3, h: 28 }); // 94 - 2

const slotEnd = computeTabInsertSlot(220, stripRect, tabRects, 10);
assert.equal(slotEnd.tabIndex, 2);
assert.deepEqual(slotEnd.ghostRect, { x: 175, y: 8, w: 3, h: 28 }); // 94 + 80 + 1

const slotEmpty = computeTabInsertSlot(50, stripRect, [], 14);
assert.equal(slotEmpty.tabIndex, 0);
assert.deepEqual(slotEmpty.ghostRect, { x: 14, y: 8, w: 3, h: 28 });

// Pure computeDropHover scenarios
const leftPane: TabGroupConfig = { id: 'p-left', tabs: ['a', 'b'], activeTabIndex: 0 };
const rightPane: TabGroupConfig = { id: 'p-right', tabs: ['c'], activeTabIndex: 0 };
const lockedPane: TabGroupConfig = { id: 'p-lock', tabs: ['d'], activeTabIndex: 0, locked: true };

const twoPaneSolved = computeLayoutRects(
	{ direction: 'horizontal', views: [leftPane, rightPane], splitPoints: [0.5] },
	{ width: 806, height: 400 },
	{ gap: 6, minPaneW: 180, minPaneH: 120 }
);

const baseInput = {
	panes: twoPaneSolved.paneList,
	sourceTabGroup: leftPane,
	dragMode: 'tab' as const,
	dragTabCount: 1,
	panePadding: 0,
	borderWidth: 1,
	tabBarHeight: 28,
	gap: 6,
	minPaneW: 180,
	minPaneH: 120,
	canDropSide: () => true
};

// Miss all panes
assert.equal(computeDropHover({ ...baseInput, point: { x: 9999, y: 100 } }), null);

// Tabbar drop (right of tab midpoint 447 -> slot 1; left of midpoint -> slot 0)
const tabbarHover = computeDropHover({
	...baseInput,
	point: { x: 500, y: 12 },
	measureTabStrip: () => ({
		stripRect: { x: 407, y: 4, w: 200, h: 28 },
		tabRects: [{ x: 407, y: 4, w: 80, h: 28 }]
	})
});
assert.ok(tabbarHover);
assert.equal(tabbarHover.kind, 'tabbar');
assert.equal(tabbarHover.pane.id, 'p-right');
assert.equal(tabbarHover.tabIndex, 1);
assert.equal(tabbarHover.blocked, false);

const tabbarHoverBefore = computeDropHover({
	...baseInput,
	point: { x: 420, y: 12 },
	measureTabStrip: () => ({
		stripRect: { x: 407, y: 4, w: 200, h: 28 },
		tabRects: [{ x: 407, y: 4, w: 80, h: 28 }]
	})
});
assert.ok(tabbarHoverBefore);
assert.equal(tabbarHoverBefore.kind, 'tabbar');
assert.equal(tabbarHoverBefore.tabIndex, 0);

// Edge split allowed on sibling pane (400px wide >= 180*2 + 6)
const edgeAllowed = computeDropHover({ ...baseInput, point: { x: 780, y: 200 } });
assert.ok(edgeAllowed);
assert.equal(edgeAllowed.kind, 'edge');
assert.equal(edgeAllowed.side, 'right');
assert.equal(edgeAllowed.blocked, false);
assert.equal(edgeAllowed.ghostRect.x, 406 + 200);
assert.equal(edgeAllowed.ghostRect.w, 200);

// Edge split blocked by minPaneW
const edgeTooNarrow = computeDropHover({
	...baseInput,
	minPaneW: 250,
	point: { x: 780, y: 200 }
});
assert.ok(edgeTooNarrow);
assert.equal(edgeTooNarrow.kind, 'edge');
assert.equal(edgeTooNarrow.blocked, true);

// Edge split blocked by canDropSide
const edgeDepthBlocked = computeDropHover({
	...baseInput,
	canDropSide: () => false,
	point: { x: 780, y: 200 }
});
assert.ok(edgeDepthBlocked);
assert.equal(edgeDepthBlocked.kind, 'edge');
assert.equal(edgeDepthBlocked.blocked, true);

// Single-tab pane self-split returns null
assert.equal(
	computeDropHover({
		...baseInput,
		sourceTabGroup: rightPane,
		point: { x: 780, y: 200 }
	}),
	null
);

// Whole-group drag self-split returns null
assert.equal(
	computeDropHover({
		...baseInput,
		dragMode: 'group',
		dragTabCount: 2,
		point: { x: 20, y: 200 }
	}),
	null
);

// Multi-tab single-tab self-split is allowed
const selfSplit = computeDropHover({ ...baseInput, point: { x: 20, y: 200 } });
assert.ok(selfSplit);
assert.equal(selfSplit.kind, 'edge');
assert.equal(selfSplit.side, 'left');

// Center drop onto self returns null; onto sibling merges
assert.equal(computeDropHover({ ...baseInput, point: { x: 200, y: 200 } }), null);
const centerMerge = computeDropHover({ ...baseInput, point: { x: 600, y: 200 } });
assert.ok(centerMerge);
assert.equal(centerMerge.kind, 'center');
assert.equal(centerMerge.pane.id, 'p-right');
assert.equal(centerMerge.blocked, false);

// Locked pane returns null
const lockedSolved = computeLayoutRects(
	lockedPane,
	{ width: 400, height: 300 },
	{ gap: 6, minPaneW: 180, minPaneH: 120 }
);
assert.equal(
	computeDropHover({
		...baseInput,
		panes: lockedSolved.paneList,
		point: { x: 200, y: 150 }
	}),
	null
);

// Pure resize decisions (ADR-0012 Part A)
assert.equal(roundSplitRatio(0.3333333), 0.3333);
assert.equal(clampSplitRatio(-0.5, 0.2, 0.8), 0.2);
assert.equal(clampSplitRatio(1.5, 0.2, 0.8), 0.8);
assert.equal(clampSplitRatio(0.33336, 0.2, 0.8), 0.3334);

// Horizontal 2-way split: pointer math + both clamp limits
const hSplit: SplitConfig = {
	direction: 'horizontal',
	views: [
		{ id: 'h0', tabs: ['a'], activeTabIndex: 0 },
		{ id: 'h1', tabs: ['b'], activeTabIndex: 0 }
	],
	splitPoints: [0.5]
};
const hSolved = computeLayoutRects(
	hSplit,
	{ width: 1006, height: 400 },
	{ gap: 6, minPaneW: 180, minPaneH: 120 }
);
const hRz = hSolved.resizers[0]!;
assert.equal(pointerToSplitRatio(hRz, 503, 6), 0.5);
assert.equal(pointerToSplitRatio(hRz, 303, 6), 0.3);
assert.equal(pointerToSplitRatio(hRz, -100, 6), roundSplitRatio(hRz.minRatio));
assert.equal(pointerToSplitRatio(hRz, 2000, 6), roundSplitRatio(hRz.maxRatio));
assert.equal(nudgeSplitRatio(hRz, 0.05), 0.55);
assert.equal(nudgeSplitRatio(hRz, -0.05), 0.45);
assert.equal(nudgeSplitRatio(hRz, -1), roundSplitRatio(hRz.minRatio));
assert.equal(nudgeSplitRatio(hRz, 1), roundSplitRatio(hRz.maxRatio));

// Vertical 2-way split: pointer math + both clamp limits
const vSplit: SplitConfig = {
	direction: 'vertical',
	views: [
		{ id: 'v0', tabs: ['a'], activeTabIndex: 0 },
		{ id: 'v1', tabs: ['b'], activeTabIndex: 0 }
	],
	splitPoints: [0.4]
};
const vSolved = computeLayoutRects(
	vSplit,
	{ width: 600, height: 806 },
	{ gap: 6, minPaneW: 180, minPaneH: 120 }
);
const vRz = vSolved.resizers[0]!;
assert.equal(pointerToSplitRatio(vRz, 403, 6), 0.5);
assert.equal(pointerToSplitRatio(vRz, 20, 6), roundSplitRatio(vRz.minRatio));
assert.equal(pointerToSplitRatio(vRz, 900, 6), roundSplitRatio(vRz.maxRatio));
assert.equal(equalizeSplitRatio(vRz), 0.5);

// 3-way split: neighbor bounds, equalize, and applySplitRatio
const threeSplit: SplitConfig = {
	direction: 'horizontal',
	views: [
		{ id: 't0', tabs: ['a'], activeTabIndex: 0 },
		{ id: 't1', tabs: ['b'], activeTabIndex: 0 },
		{ id: 't2', tabs: ['c'], activeTabIndex: 0 }
	],
	splitPoints: [0.25, 0.7]
};
const threeSolved = computeLayoutRects(
	threeSplit,
	{ width: 1212, height: 400 },
	{ gap: 6, minPaneW: 180, minPaneH: 120 }
);
const rz0 = threeSolved.resizers[0]!;
const rz1 = threeSolved.resizers[1]!;
assert.equal(equalizeSplitRatio(rz0), 0.35); // midpoint(0, 0.7)
assert.equal(equalizeSplitRatio(rz1), 0.625); // midpoint(0.25, 1)
assert.equal(pointerToSplitRatio(rz0, 1000, 6), roundSplitRatio(rz0.maxRatio));
assert.equal(pointerToSplitRatio(rz1, 0, 6), roundSplitRatio(rz1.minRatio));
const b0 = splitBoundsForIndex(threeSplit, 0);
assert.equal(roundSplitRatio(b0.min), 0.1);
assert.equal(roundSplitRatio(b0.max), 0.6);
assert.deepEqual(applySplitRatio(threeSplit, 0, 0.25, b0), { ratio: 0.25, changed: false });
assert.deepEqual(applySplitRatio(threeSplit, 0, 0.9, b0), { ratio: 0.6, changed: true });
assert.equal(threeSplit.splitPoints[0], 0.6);

console.log(`core-boundary smoke: ok (${files.length} pure files)`);

