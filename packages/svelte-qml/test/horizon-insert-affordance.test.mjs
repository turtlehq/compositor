import test from 'node:test';
import assert from 'node:assert/strict';
import {
	INSERT_DWELL_MS,
	INSERT_SLOP_PX,
	canInsertPaneAtGutter,
	insertPaneAtGutter,
	parseResizerId,
	tabGapInsertion,
	withinDwellSlop
} from '../../../apps/compositor/src/layout/insert-affordance.js';
import { computeLayoutRects, collectTabViewIds } from '@turtle.tech/compositor';

test('insert affordance: parse resizer id and dwell slop', () => {
	assert.equal(INSERT_DWELL_MS, 3000);
	assert.deepEqual(parseResizerId('rz:r:0'), { path: 'r', index: 0 });
	assert.deepEqual(parseResizerId('rz:r.0.1:2'), { path: 'r.0.1', index: 2 });
	assert.equal(parseResizerId('pane:r:0'), null);
	const current = { key: 'pane:rz:r:0', anchorX: 100, anchorY: 50 };
	assert.equal(withinDwellSlop(current, 'pane:rz:r:0', { x: 102, y: 52 }), true);
	assert.equal(withinDwellSlop(current, 'pane:rz:r:0', { x: 100 + INSERT_SLOP_PX + 1, y: 50 }), false);
	assert.equal(withinDwellSlop(current, 'pane:rz:r:1', { x: 100, y: 50 }), false);
});

test('insert affordance: pane gutter insertion keeps the gutter centered in the new pane', () => {
	const config = {
		root: {
			direction: 'horizontal',
			splitPoints: [0.5],
			views: [
				{ id: 'p-left', tabs: ['v-left'], activeTabIndex: 0 },
				{ id: 'p-right', tabs: ['v-right'], activeTabIndex: 0 }
			]
		}
	};
	const result = insertPaneAtGutter(config, 'rz:r:0', 'v-new');
	assert.ok(result);
	assert.equal(result.newViewId, 'v-new');
	assert.notEqual(result.newPaneId, 'p-left')
	const parsed = computeLayoutRects(result.config.root, { width: 1000, height: 600 }, { gap: 6, outerPadding: 0, minPaneW: 180, minPaneH: 120 });
	assert.deepEqual(parsed.paneList.map((p) => p.config.tabs[0]), ['v-left', 'v-new', 'v-right']);
	assert.deepEqual(result.config.root.splitPoints, [0.375, 0.625]);
	assert.ok(result.newPaneId && result.newPaneId !== 'p-left' && result.newPaneId !== 'p-right');
	assert.equal(collectTabViewIds(result.config).join(','), 'v-left,v-new,v-right');
	// Original config is not mutated.
	assert.deepEqual(config.root.views.map((p) => p.tabs[0]), ['v-left', 'v-right']);
});

test('insert affordance: nested split gutter inserts at that split, not inside a leaf pane', () => {
	const config = {
		root: {
			direction: 'horizontal',
			splitPoints: [0.48],
			views: [
				{ id: 'p-main', tabs: ['v-main'], activeTabIndex: 0 },
				{
					direction: 'vertical',
					splitPoints: [0.5],
					views: [
						{ id: 'p-top', tabs: ['v-top'], activeTabIndex: 0 },
						{ id: 'p-bot', tabs: ['v-bot'], activeTabIndex: 0 }
					]
				}
			]
		}
	};
	const result = insertPaneAtGutter(config, 'rz:r:0', 'v-mid');
	assert.ok(result);
	assert.equal(result.config.root.views.length, 3);
	assert.deepEqual(result.config.root.views.map((v) => (v.tabs ? v.tabs[0] : 'split')), ['v-main', 'v-mid', 'split']);
	assert.deepEqual(result.config.root.splitPoints, [0.355, 0.605]);
	assert.equal(result.config.root.views[2].direction, 'vertical');
	assert.equal(result.config.root.views[2].views.length, 2);
	assert.equal(insertPaneAtGutter(config, 'rz:r:9', 'v-nope'), null);
	assert.equal(insertPaneAtGutter(config, 'rz:r:0', ''), null);
});

test('insert affordance: gutter insertion checks minimum pane sizes', () => {
	const config = {
		root: {
			direction: 'horizontal',
			splitPoints: [0.5],
			views: [
				{ id: 'p-left', tabs: ['v-left'], activeTabIndex: 0 },
				{ id: 'p-right', tabs: ['v-right'], activeTabIndex: 0 }
			]
		}
	};
	const opts = { gap: 6, outerPadding: 6, minPaneW: 180, minPaneH: 120 };
	assert.equal(canInsertPaneAtGutter(config, 'rz:r:0', { width: 1000, height: 600 }, opts), true);
	assert.equal(canInsertPaneAtGutter(config, 'rz:r:0', { width: 420, height: 600 }, opts), false);
	assert.equal(canInsertPaneAtGutter(config, 'rz:r:9', { width: 1000, height: 600 }, opts), false);
});

test('insert affordance: tab gap hit-testing returns the boundary index and midpoint', () => {
	const stripRect = { x: 0, y: 0, w: 300, h: 24 };
	const tabRects = [
		{ x: 0, y: 0, w: 80, h: 24 },
		{ x: 84, y: 0, w: 100, h: 24 },
		{ x: 188, y: 0, w: 70, h: 24 }
	];
	assert.deepEqual(tabGapInsertion({ x: 82, y: 12 }, stripRect, tabRects), {
		index: 1,
		x: 82,
		y: 12,
		gapStart: 80,
		gapEnd: 84
	});
	assert.equal(tabGapInsertion({ x: 186, y: 20 }, stripRect, tabRects).index, 2);
	// Mid-tab is not a gap.
	assert.equal(tabGapInsertion({ x: 40, y: 12 }, stripRect, tabRects), null);
	// Outside the strip vertically.
	assert.equal(tabGapInsertion({ x: 82, y: 30 }, stripRect, tabRects), null);
	// Single tab has no interior boundary.
	assert.equal(tabGapInsertion({ x: 82, y: 12 }, stripRect, [tabRects[0]]), null);
});
