import test from 'node:test';
import assert from 'node:assert/strict';
import {
	TAB_COUNTER_PAD,
	activeTabPillRect,
	computeRevealScroll,
	maskAlphaColor,
	measurePaneTabLayout,
	nextStepScrollTarget,
	overflowCountsFor
} from '../../../apps/compositor/src/layout/tab-strip-layout.js';

test('maskAlphaColor clamps to [0, 1] and emits #AARRGGBB white', () => {
	assert.equal(maskAlphaColor(-0.5), '#00ffffff');
	assert.equal(maskAlphaColor(0), '#00ffffff');
	assert.equal(maskAlphaColor(1), '#ffffffff');
	assert.equal(maskAlphaColor(1.5), '#ffffffff');
	assert.equal(maskAlphaColor(0.5), '#80ffffff');
});

test('measurePaneTabLayout computes cumulative rects and maxScroll', () => {
	const pane = { id: 'p1', config: { tabs: ['a', 'b', 'c'], activeTabIndex: 0 } };
	const viewportNodes = new Map([['p1', { w: 200 }]]);
	const tabNodes = new Map([
		['p1:a', { w: 80 }],
		['p1:b', { w: 90 }],
		['p1:c', { w: 100 }]
	]);
	const m = measurePaneTabLayout(pane, viewportNodes, tabNodes, (n) => ({ width: n.w }), 4);
	assert.ok(m);
	assert.equal(m.viewportW, 200);
	assert.equal(m.contentW, 278); // 80 + 4 + 90 + 4 + 100
	assert.equal(m.maxScroll, 78);
	assert.deepEqual(m.tabs, [
		{ id: 'a', left: 0, right: 80, w: 80 },
		{ id: 'b', left: 84, right: 174, w: 90 },
		{ id: 'c', left: 178, right: 278, w: 100 }
	]);
});

test('activeTabPillRect applies strip scroll in layout space', () => {
	const pane = { config: { tabs: ['a', 'b', 'c'], activeTabIndex: 2 } };
	const entry = {
		scrollX: 120,
		tabs: [
			{ id: 'a', left: 0, w: 80 },
			{ id: 'b', left: 84, w: 90 },
			{ id: 'c', left: 178, w: 100 }
		]
	};
	assert.deepEqual(activeTabPillRect(pane, entry, 24), { x: 58, y: 0, w: 100, h: 24 });
});

test('overflowCountsFor and computeRevealScroll account for counter padding', () => {
	const tabs = [
		{ id: 'a', left: 0, right: 80, w: 80 },
		{ id: 'b', left: 84, right: 174, w: 90 },
		{ id: 'c', left: 178, right: 278, w: 100 }
	];
	const m = { viewportW: 200, contentW: 278, tabs, maxScroll: 78 };

	assert.deepEqual(overflowCountsFor(tabs, 200, 0), { left: 0, right: 1 });
	assert.deepEqual(overflowCountsFor(tabs, 200, 78), { left: 1, right: 0 });

	// Active tab 'c' is clipped right at scrollX=0; reveal clamps to maxScroll=78
	const paneRight = { config: { activeTabIndex: 2 } };
	assert.equal(computeRevealScroll(paneRight, m, 0), 78);

	// Active tab 'a' is clipped left at scrollX=78; reveal clamps to 0
	const paneLeft = { config: { activeTabIndex: 0 } };
	assert.equal(computeRevealScroll(paneLeft, m, 78), 0);
});

test('nextStepScrollTarget steps cleanly to bring next clipped tab into view', () => {
	assert.equal(nextStepScrollTarget(null, 1), null);
	const tabs = [
		{ id: 'a', left: 0, right: 80, w: 80 },
		{ id: 'b', left: 84, right: 174, w: 90 },
		{ id: 'c', left: 178, right: 278, w: 100 }
	];
	// Forward from 0 with right counter visible
	const fwd = nextStepScrollTarget({ tabs, viewportW: 200, scrollX: 0, leftCount: 0, rightCount: 1 }, 1);
	assert.equal(fwd, 174 - (200 - TAB_COUNTER_PAD));

	// Backward from 78 with left counter visible (viewLeft = 78 + 42 = 120): first clipped tab going left is 'b' (left=84)
	const back = nextStepScrollTarget({ tabs, viewportW: 200, scrollX: 78, leftCount: 1, rightCount: 0 }, -1);
	assert.equal(back, 78 + (84 - (78 + TAB_COUNTER_PAD)));
});
