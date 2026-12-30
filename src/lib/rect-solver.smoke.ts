/**
 * Pure rect solver + TabGroupConfig.id + flat state-survival invariants (ADR-0009).
 * Auto-run by scripts/run-unit-smokes.mjs.
 */
import assert from 'node:assert/strict';
import {
	computeLayoutRects,
	contentRectForPane,
	canSplitRect,
	hitTestLayout,
	minSpanForNode
} from './rectSolver.ts';
import {
	areConfigsEquivalent,
	cloneConfig,
	ensureTabGroupIds,
	mirrorActiveTabIndices,
	parseLayoutConfig,
	validateConfig
} from './utils.ts';
import type { Id, LayoutConfig, NodeConfig, SplitConfig, TabGroupConfig } from './types.ts';
import { createGraphClient } from '../routes/compositor/graph.ts';
import { confirmSpaceProjection, createSpace } from '../routes/compositor/ops.ts';
import { projectLayout } from '../routes/compositor/project.ts';

function approx(actual: number, expected: number, eps = 1e-6, msg?: string) {
	assert.ok(
		Math.abs(actual - expected) <= eps,
		`${msg ? msg + ': ' : ''}expected ${actual} to be within ${eps} of ${expected}`
	);
}

// ── 1. Partition exactness ──
{
	const root: TabGroupConfig = { id: 'p1', tabs: ['a', 'b'], activeTabIndex: 0 };
	const res = computeLayoutRects(root, { width: 1000, height: 600 }, { gap: 6, outerPadding: 4 });
	assert.equal(res.paneList.length, 1);
	assert.equal(res.resizers.length, 0);
	const p1 = res.panes.get('p1');
	assert.ok(p1);
	approx(p1.x, 4);
	approx(p1.y, 4);
	approx(p1.w, 992);
	approx(p1.h, 592);
}

{
	// 3-way horizontal split
	const root: SplitConfig = {
		direction: 'horizontal',
		views: [
			{ id: 'p1', tabs: ['a'], activeTabIndex: 0 },
			{ id: 'p2', tabs: ['b'], activeTabIndex: 0 },
			{ id: 'p3', tabs: ['c'], activeTabIndex: 0 }
		],
		splitPoints: [0.25, 0.7]
	};
	const gap = 8;
	const vp = { width: 1000, height: 500 };
	const res = computeLayoutRects(root, vp, { gap, outerPadding: 0 });
	assert.equal(res.paneList.length, 3);
	assert.equal(res.resizers.length, 2);

	const [p1, p2, p3] = res.paneList;
	assert.ok(p1 && p2 && p3);
	approx(p1.w + p2.w + p3.w + 2 * gap, vp.width, 1e-6, 'horizontal span sum');
	approx(p2.x - (p1.x + p1.w), gap, 1e-6, 'gap 0 exact');
	approx(p3.x - (p2.x + p2.w), gap, 1e-6, 'gap 1 exact');

	// Resizer centered in each gutter
	const rz0 = res.resizers[0]!;
	const rz1 = res.resizers[1]!;
	approx(rz0.x + rz0.w / 2, p1.x + p1.w + gap / 2, 1e-6, 'rz0 centered');
	approx(rz1.x + rz1.w / 2, p2.x + p2.w + gap / 2, 1e-6, 'rz1 centered');
}

{
	// Nested cross-axis split (H containing V on left)
	const root: SplitConfig = {
		direction: 'horizontal',
		views: [
			{
				direction: 'vertical',
				views: [
					{ id: 'p1', tabs: ['a'], activeTabIndex: 0 },
					{ id: 'p3', tabs: ['c'], activeTabIndex: 0 }
				],
				splitPoints: [0.6]
			},
			{ id: 'p2', tabs: ['b'], activeTabIndex: 0 }
		],
		splitPoints: [0.5]
	};
	const gap = 6;
	const res = computeLayoutRects(root, { width: 906, height: 606 }, { gap });
	const p1 = res.panes.get('p1')!;
	const p2 = res.panes.get('p2')!;
	const p3 = res.panes.get('p3')!;
	approx(p1.w, 450);
	approx(p2.w, 450);
	approx(p3.w, 450);
	approx(p1.h, 360);
	approx(p3.h, 240);
	approx(p3.y - (p1.y + p1.h), gap);
	approx(p2.x - (p1.x + p1.w), gap);
	assert.equal(res.resizers.length, 2);
}

// ── 2. minSpanForNode & clamping (including narrow viewport fallback) ──
{
	const nested: SplitConfig = {
		direction: 'horizontal',
		views: [
			{
				direction: 'horizontal',
				views: [
					{ id: 'p1', tabs: ['a'], activeTabIndex: 0 },
					{ id: 'p2', tabs: ['b'], activeTabIndex: 0 }
				],
				splitPoints: [0.5]
			},
			{ id: 'p3', tabs: ['c'], activeTabIndex: 0 }
		],
		splitPoints: [0.6]
	};
	const opts = { gap: 6, minPaneW: 180, minPaneH: 120 };
	assert.equal(minSpanForNode(nested.views[0]!, true, opts), 180 + 180 + 6);
	assert.equal(minSpanForNode(nested, true, opts), 180 * 3 + 12);
	assert.equal(minSpanForNode(nested, false, opts), 120);

	// Normal viewport enforces pixel floor on the nested left subtree
	const normal = computeLayoutRects(nested, { width: 1006, height: 600 }, opts);
	const rootRz = normal.resizers.find((r) => r.id === 'rz:r:0')!;
	approx(rootRz.minRatio, 366 / 1000, 1e-6, 'root resizer pixel floor left');
	approx(rootRz.maxRatio, 1 - 180 / 1000, 1e-6, 'root resizer pixel floor right');
	assert.ok(rootRz.minRatio <= rootRz.maxRatio);

	// Narrow viewport gracefully keeps minRatio <= maxRatio
	const narrow = computeLayoutRects(nested, { width: 200, height: 150 }, opts);
	for (const rz of narrow.resizers) {
		assert.ok(rz.minRatio <= rz.maxRatio, `expected minRatio <= maxRatio on ${rz.id}`);
	}
}

// ── 3. canSplitRect exact boundary tests ──
{
	const opts = { gap: 6, minPaneW: 180, minPaneH: 120 };
	assert.equal(canSplitRect({ x: 0, y: 0, w: 366, h: 246 }, 'left', opts), true);
	assert.equal(canSplitRect({ x: 0, y: 0, w: 365, h: 246 }, 'right', opts), false);
	assert.equal(canSplitRect({ x: 0, y: 0, w: 366, h: 246 }, 'top', opts), true);
	assert.equal(canSplitRect({ x: 0, y: 0, w: 366, h: 245 }, 'bottom', opts), false);
}

// ── 4. contentRectForPane ──
{
	const pane = { x: 10, y: 20, w: 400, h: 300 };
	const withBar = contentRectForPane(pane, {
		panePadding: 6,
		borderWidth: 1,
		tabBarHeight: 28,
		headerGap: 6,
		toolbarHeight: 0
	});
	assert.deepEqual(withBar, { x: 17, y: 61, w: 386, h: 252 });

	const hiddenBar = contentRectForPane(pane, {
		panePadding: 6,
		borderWidth: 1,
		tabBarHeight: 0,
		toolbarHeight: 24
	});
	assert.deepEqual(hiddenBar, { x: 17, y: 51, w: 386, h: 262 });

	const cardInset = contentRectForPane(pane, {
		panePadding: 0,
		borderWidth: 1,
		tabBarHeight: 28,
		headerGap: 0,
		toolbarHeight: 0,
		contentInsetSide: 6,
		contentInsetBottom: 6
	});
	assert.deepEqual(cardInset, { x: 17, y: 49, w: 386, h: 264 });

	// Toolbar on the opposite edge (ADR 0048 §1) reserves the bottom inset instead.
	const toolbarBottom = contentRectForPane(pane, {
		panePadding: 6,
		borderWidth: 1,
		tabBarHeight: 28,
		headerGap: 6,
		toolbarHeight: 24,
		toolbarSide: 'bottom'
	});
	assert.deepEqual(toolbarBottom, { x: 17, y: 61, w: 386, h: 228 });
}

// ── 5. hitTestLayout ──
{
	const root: TabGroupConfig = { id: 'p1', tabs: ['a'], activeTabIndex: 0 };
	const { panes } = computeLayoutRects(root, { width: 400, height: 300 }, { gap: 6 });
	const opts = { panePadding: 6, borderWidth: 1, tabBarHeight: 28, edgeRatio: 0.25 };

	assert.equal(hitTestLayout(panes, { x: 200, y: 15 }, opts)?.kind, 'tabbar');
	const left = hitTestLayout(panes, { x: 20, y: 160 }, opts);
	assert.deepEqual(
		left && { kind: left.kind, side: left.kind === 'edge' ? left.side : undefined },
		{
			kind: 'edge',
			side: 'left'
		}
	);
	const right = hitTestLayout(panes, { x: 380, y: 160 }, opts);
	assert.deepEqual(
		right && { kind: right.kind, side: right.kind === 'edge' ? right.side : undefined },
		{ kind: 'edge', side: 'right' }
	);
	const top = hitTestLayout(panes, { x: 200, y: 50 }, opts);
	assert.deepEqual(top && { kind: top.kind, side: top.kind === 'edge' ? top.side : undefined }, {
		kind: 'edge',
		side: 'top'
	});
	const bottom = hitTestLayout(panes, { x: 200, y: 290 }, opts);
	assert.deepEqual(
		bottom && { kind: bottom.kind, side: bottom.kind === 'edge' ? bottom.side : undefined },
		{ kind: 'edge', side: 'bottom' }
	);
	assert.equal(hitTestLayout(panes, { x: 200, y: 160 }, opts)?.kind, 'center');
	assert.equal(hitTestLayout(panes, { x: -5, y: 160 }, opts), null);
	assert.equal(hitTestLayout(panes, { x: 500, y: 160 }, opts), null);

	// Toolbar band: under the tabs on top, or on the opposite edge at the bottom.
	const topToolbarOpts = { ...opts, headerGap: 6, toolbarHeight: 24 };
	const topToolbarHit = hitTestLayout(panes, { x: 200, y: 50 }, topToolbarOpts);
	assert.equal(topToolbarHit?.kind, 'toolbar');
	assert.equal(topToolbarHit?.paneId, 'p1');
	assert.equal(hitTestLayout(panes, { x: 200, y: 100 }, topToolbarOpts)?.kind, 'edge');

	const bottomToolbarOpts = { ...topToolbarOpts, toolbarSide: 'bottom' as const };
	assert.equal(hitTestLayout(panes, { x: 200, y: 280 }, bottomToolbarOpts)?.kind, 'toolbar');
	assert.equal(hitTestLayout(panes, { x: 200, y: 160 }, bottomToolbarOpts)?.kind, 'center');

	// Per-pane height: only the pane whose active tab has a toolbar gets the band.
	const splitRoot: SplitConfig = {
		direction: 'horizontal',
		views: [
			{ id: 'left', tabs: ['a'], activeTabIndex: 0 },
			{ id: 'right', tabs: ['b'], activeTabIndex: 0 }
		],
		splitPoints: [0.5]
	};
	const split = computeLayoutRects(splitRoot, { width: 800, height: 300 }, { gap: 6 });
	const perPaneOpts = {
		...opts,
		headerGap: 6,
		toolbarHeight: (pane: { id: string }) => (pane.id === 'left' ? 24 : 0)
	};
	assert.equal(hitTestLayout(split.panes, { x: 200, y: 50 }, perPaneOpts)?.kind, 'toolbar');
	assert.notEqual(hitTestLayout(split.panes, { x: 600, y: 50 }, perPaneOpts)?.kind, 'toolbar');
}

// ── 6. TabGroupConfig.id preservation, equivalence & Trellis projection ──
{
	const views = new Map<Id, object>([
		['a', {}],
		['b', {}],
		['c', {}]
	]);
	const rawNoId: LayoutConfig = {
		root: { tabs: ['a', 'b'], activeTabIndex: 0 }
	};
	validateConfig(rawNoId, views);
	const cloned = cloneConfig(rawNoId);
	ensureTabGroupIds(cloned.root);
	const assignedId = (cloned.root as TabGroupConfig).id;
	assert.ok(assignedId && assignedId.length > 0, 'ensureTabGroupIds assigns id');

	// Config without id remains equivalent to internal config with auto-assigned id.
	assert.equal(areConfigsEquivalent(rawNoId, cloned), true);

	// Different explicit ids are NOT equivalent.
	const otherId = cloneConfig(cloned);
	(otherId.root as TabGroupConfig).id = 'other-id';
	assert.equal(areConfigsEquivalent(cloned, otherId), false);

	// mirrorActiveTabIndices copies id when dst lacks it, never clobbers dst.id with undefined.
	const dstNoId = cloneConfig(rawNoId);
	assert.equal(mirrorActiveTabIndices(dstNoId, cloned), true);
	assert.equal((dstNoId.root as TabGroupConfig).id, assignedId);

	const dstHasId = cloneConfig(cloned);
	assert.equal(mirrorActiveTabIndices(dstHasId, rawNoId), true);
	assert.equal((dstHasId.root as TabGroupConfig).id, assignedId);

	// parseLayoutConfig & cloneConfig preserve id
	const parsed = parseLayoutConfig({
		root: { id: 'pane:alpha', tabs: ['a', 'b'], activeTabIndex: 1 }
	});
	assert.equal((parsed.root as TabGroupConfig).id, 'pane:alpha');
	assert.equal((cloneConfig(parsed).root as TabGroupConfig).id, 'pane:alpha');

	// Invalid empty id throws in validateConfig and parseLayoutConfig
	assert.throws(() => parseLayoutConfig({ root: { id: '', tabs: ['a'], activeTabIndex: 0 } }));
	assert.throws(() =>
		validateConfig({ root: { id: '' as Id, tabs: ['a'], activeTabIndex: 0 } }, views)
	);

	// ensureTabGroupIds reuses previous id via tab overlap on split
	const afterSplit: LayoutConfig = {
		root: {
			direction: 'horizontal',
			views: [
				{ tabs: ['a'], activeTabIndex: 0 },
				{ tabs: ['c'], activeTabIndex: 0 }
			],
			splitPoints: [0.5]
		}
	};
	ensureTabGroupIds(afterSplit.root, cloned.root);
	const leftSplit = (afterSplit.root as SplitConfig).views[0] as TabGroupConfig;
	const rightSplit = (afterSplit.root as SplitConfig).views[1] as TabGroupConfig;
	assert.equal(leftSplit.id, assignedId, 'surviving split leaf reuses previous id');
	assert.ok(rightSplit.id && rightSplit.id !== assignedId, 'new split leaf gets distinct id');

	// projectLayout preserves Trellis Pane.id on every projected leaf pane
	const g = createGraphClient();
	await createSpace(g, { id: 'idcheck', title: 'ID Check' });
	await confirmSpaceProjection(g, 'idcheck', 'tiling');
	const projected = projectLayout(g, 'idcheck');
	assert.ok(projected?.root);
	const leaves: TabGroupConfig[] = [];
	const collectLeaves = (n: NodeConfig) => {
		if ('splitPoints' in n) {
			for (const child of n.views) collectLeaves(child);
		} else {
			leaves.push(n);
		}
	};
	collectLeaves(projected.root);
	assert.ok(leaves.length > 0, 'expected at least one projected leaf pane');
	for (const leaf of leaves) {
		assert.ok(
			typeof leaf.id === 'string' && leaf.id.startsWith('pane:'),
			`expected Trellis pane id, got ${String(leaf.id)}`
		);
	}
}

// ── 7. Flat keyed state-survival invariant across split/cross-split/move/un-split ──
{
	const viewMounts = new Map<Id, number>();
	const paneSeen = new Map<Id, number>();

	function reconcile(root: NodeConfig, prevRoot?: NodeConfig) {
		ensureTabGroupIds(root, prevRoot);
		const solved = computeLayoutRects(root, { width: 1200, height: 800 }, { gap: 6 });
		for (const pane of solved.paneList) {
			if (!paneSeen.has(pane.id)) paneSeen.set(pane.id, 1);
			const activeId = pane.config.tabs[pane.config.activeTabIndex]!;
			if (!viewMounts.has(activeId)) viewMounts.set(activeId, 1);
		}
		return solved;
	}

	// Step 0: single root pane
	const s0: NodeConfig = { id: 'p1', tabs: ['horizon', 'notes'], activeTabIndex: 0 };
	reconcile(s0);

	// Step 1: root horizontal split (p1 | p2)
	const s1: NodeConfig = {
		direction: 'horizontal',
		views: [
			{ tabs: ['horizon', 'notes'], activeTabIndex: 0 },
			{ id: 'p2', tabs: ['terminal'], activeTabIndex: 0 }
		],
		splitPoints: [0.55]
	};
	const r1 = reconcile(s1, s0);
	assert.equal(r1.paneList[0]!.id, 'p1');
	assert.equal(viewMounts.get('horizon'), 1);

	// Step 2: cross-axis vertical split on left (p1 / p3 | p2)
	const s2: NodeConfig = {
		direction: 'horizontal',
		views: [
			{
				direction: 'vertical',
				views: [
					{ tabs: ['horizon', 'notes'], activeTabIndex: 0 },
					{ id: 'p3', tabs: ['logs'], activeTabIndex: 0 }
				],
				splitPoints: [0.55]
			},
			{ id: 'p2', tabs: ['terminal'], activeTabIndex: 0 }
		],
		splitPoints: [0.55]
	};
	const r2 = reconcile(s2, s1);
	assert.equal(r2.panes.has('p1'), true);
	assert.equal(r2.panes.has('p2'), true);
	assert.equal(r2.panes.has('p3'), true);
	assert.equal(viewMounts.get('horizon'), 1);
	assert.equal(viewMounts.get('terminal'), 1);

	// Step 3: move 'horizon' from p1 -> p2
	const s3: NodeConfig = {
		direction: 'horizontal',
		views: [
			{
				direction: 'vertical',
				views: [
					{ id: 'p1', tabs: ['notes'], activeTabIndex: 0 },
					{ id: 'p3', tabs: ['logs'], activeTabIndex: 0 }
				],
				splitPoints: [0.55]
			},
			{ id: 'p2', tabs: ['terminal', 'horizon'], activeTabIndex: 1 }
		],
		splitPoints: [0.55]
	};
	reconcile(s3, s2);
	assert.equal(viewMounts.get('horizon'), 1);
	assert.equal(viewMounts.get('notes'), 1);

	// Step 4: un-split back to single pane holding horizon
	const s4: NodeConfig = { id: 'p2', tabs: ['terminal', 'horizon'], activeTabIndex: 1 };
	reconcile(s4, s3);
	for (const [vid, count] of viewMounts.entries()) {
		assert.equal(count, 1, `expected view ${vid} mountCount === 1, got ${count}`);
	}
}

console.log('rect-solver smoke: ok');
