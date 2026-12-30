import test from 'node:test';
import assert from 'node:assert/strict';
import {
	computeDropHover,
	computeLayoutRects,
	contentRectForPane,
	hitTestLayout
} from '../src/vendor/horizon-core.js';

// ADR 0048 §1/§6: the window toolbar reserves space on the edge opposite the
// tab strip, belongs to the active tab so each pane may reserve its own height,
// and is chrome (not a drop target).

test('vendor core: toolbar reserves top or bottom inset', () => {
	const pane = { x: 10, y: 20, w: 400, h: 300 };
	const opts = {
		panePadding: 6,
		borderWidth: 1,
		tabBarHeight: 28,
		headerGap: 6,
		toolbarHeight: 24
	};
	assert.deepEqual(contentRectForPane(pane, { ...opts, toolbarSide: 'top' }), {
		x: 17,
		y: 91,
		w: 386,
		h: 222
	});
	assert.deepEqual(contentRectForPane(pane, { ...opts, toolbarSide: 'bottom' }), {
		x: 17,
		y: 61,
		w: 386,
		h: 222
	});
});

test('vendor core: hit test reports a toolbar band per pane', () => {
	const root = {
		direction: 'horizontal',
		views: [
			{ id: 'left', tabs: ['a'], activeTabIndex: 0 },
			{ id: 'right', tabs: ['b'], activeTabIndex: 0 }
		],
		splitPoints: [0.5]
	};
	const { panes } = computeLayoutRects(root, { width: 800, height: 300 }, { gap: 6 });
	const opts = {
		panePadding: 6,
		borderWidth: 1,
		tabBarHeight: 28,
		headerGap: 6,
		toolbarHeight: (pane) => (pane.id === 'left' ? 24 : 0)
	};
	const left = hitTestLayout(panes, { x: 200, y: 50 }, opts);
	assert.equal(left?.kind, 'toolbar');
	assert.equal(left?.paneId, 'left');
	assert.notEqual(hitTestLayout(panes, { x: 600, y: 50 }, opts)?.kind, 'toolbar');

	const bottom = hitTestLayout(
		panes,
		{ x: 200, y: 280 },
		{ ...opts, toolbarHeight: 24, toolbarSide: 'bottom' }
	);
	assert.equal(bottom?.kind, 'toolbar');
});

test('vendor core: drop hover never targets toolbar chrome', () => {
	const source = { id: 'src', tabs: ['a'], activeTabIndex: 0 };
	const target = { id: 'dst', tabs: ['b'], activeTabIndex: 0 };
	const root = {
		direction: 'horizontal',
		views: [source, target],
		splitPoints: [0.5]
	};
	const { panes } = computeLayoutRects(root, { width: 806, height: 400 }, { gap: 6 });
	const input = {
		panes,
		sourceTabGroup: source,
		dragMode: 'tab',
		dragTabCount: 1,
		panePadding: 6,
		borderWidth: 1,
		tabBarHeight: 28,
		toolbarHeight: (pane) => (pane.id === 'dst' ? 24 : 0),
		gap: 6,
		minPaneW: 180,
		minPaneH: 120,
		canDropSide: () => true
	};
	// y=50: inside the left pane's header gap (no toolbar), inside dst's toolbar band.
	assert.equal(computeDropHover({ ...input, point: { x: 600, y: 50 } }), null);
});
