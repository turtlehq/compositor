import test from 'node:test';
import assert from 'node:assert/strict';
import {
	animatedTabbarMetrics,
	animatedToolbarHeight,
	contentOptsForPane,
	isPaneSidebarOpen,
	nextSidebarPresence,
	nextTabbarPresence,
	nextToolbarPresence,
	paneChromeMetrics,
	stepSidebarPresenceMap,
	stepTabbarPresenceMap,
	stepToolbarPresenceMap,
	togglePaneSidebarMap
} from '../../../apps/compositor/src/motion/pane-chrome-presence.js';

const paneGrouped = { id: 'p1', config: { tabs: ['v1'], activeTabIndex: 0, grouped: true } };
const paneUngrouped = { id: 'p2', config: { tabs: ['v2'], activeTabIndex: 0, grouped: false } };
const sampleToolbar = { v1: { url: 'https://example.com' } };
const sampleSidebars = { v1: { left: { title: 'Nav', width: 180, defaultOpen: false } } };

test('toolbar presence mounts at 1, animates hide/show, and snaps when requested', () => {
	const init = nextToolbarPresence([paneGrouped], new Map(), false, {
		now: 0,
		durationMs: 200,
		curveName: 'snappy',
		snap: false,
		toolbarHeight: 28,
		viewToolbars: sampleToolbar,
		viewSidebars: {}
	});
	assert.equal(init.animating, false);
	assert.equal(init.next.get('p1').progress, 1);
	assert.equal(animatedToolbarHeight(paneGrouped, init.next, sampleToolbar, 28, {}), 28);

	// Hide with animation
	const hiding = nextToolbarPresence([paneGrouped], init.next, true, {
		now: 10,
		durationMs: 200,
		curveName: 'snappy',
		snap: false,
		toolbarHeight: 0,
		viewToolbars: sampleToolbar,
		viewSidebars: {}
	});
	assert.equal(hiding.animating, true);
	assert.equal(hiding.next.get('p1').to, 0);

	// Mid-flight step
	const mid = stepToolbarPresenceMap(hiding.next, 110);
	assert.equal(mid.animating, true);
	const midP = mid.next.get('p1').progress;
	assert.ok(midP > 0 && midP < 1);

	// Complete hide retains progress=0 entry matching original contract
	const done = stepToolbarPresenceMap(mid.next, 300);
	assert.equal(done.animating, false);
	assert.equal(done.next.get('p1').progress, 0);

	// Snap show jumps immediately to 1
	const snapped = nextToolbarPresence([paneGrouped], done.next, true, {
		now: 350,
		durationMs: 200,
		curveName: 'snappy',
		snap: true,
		toolbarHeight: 28,
		viewToolbars: sampleToolbar,
		viewSidebars: {}
	});
	assert.equal(snapped.animating, false);
	assert.equal(snapped.next.get('p1').progress, 1);
});

test('tabbar presence follows ADR-0020 grouped state and supports animated/snap hide', () => {
	const init = nextTabbarPresence([paneGrouped, paneUngrouped], new Map(), false, {
		now: 0,
		durationMs: 170,
		curveName: 'snappy',
		snap: false,
		tabBarHeight: 24
	});
	assert.equal(init.animating, false);
	assert.equal(animatedTabbarMetrics(paneGrouped, init.next, 24).height, 24);
	assert.equal(animatedTabbarMetrics(paneUngrouped, init.next, 24).height, 0);

	// Ungrouping p1 animates hide
	const ungroupedP1 = { ...paneGrouped, config: { ...paneGrouped.config, grouped: false } };
	const hiding = nextTabbarPresence([ungroupedP1], init.next, true, {
		now: 10,
		durationMs: 170,
		curveName: 'snappy',
		snap: false,
		tabBarHeight: 24
	});
	assert.equal(hiding.animating, true);
	const done = stepTabbarPresenceMap(hiding.next, 500);
	assert.equal(done.animating, false);
	assert.equal(done.next.get('p1').progress, 0);

	// Snap hide drops entry immediately
	const snapHide = nextTabbarPresence([ungroupedP1], init.next, true, {
		now: 10,
		durationMs: 170,
		curveName: 'snappy',
		snap: true,
		tabBarHeight: 24
	});
	assert.equal(snapHide.animating, false);
	assert.equal(snapHide.next.has('p1'), false);
});

test('paneChromeMetrics zeroes pane chrome for ungrouped panes only', () => {
	const metrics = { panePadding: 6, borderWidth: 1, headerGap: 6, gap: 6, tabBarHeight: 24 };
	assert.deepEqual(paneChromeMetrics(paneGrouped, metrics), metrics);
	assert.deepEqual(paneChromeMetrics(paneUngrouped, metrics), {
		panePadding: 0,
		borderWidth: 0,
		headerGap: 0,
		gap: 0,
		tabBarHeight: 24
	});
	const opts = contentOptsForPane(paneUngrouped, metrics, new Map(), new Map(), {}, 28, {}, 24);
	assert.equal(opts.panePadding, 0);
	assert.equal(opts.borderWidth, 0);
	assert.equal(opts.headerGap, 0);
});

test('sidebar toggle and presence respect keyPrefix scoping and drop on close completion', () => {
	const openMap = new Map();
	assert.equal(isPaneSidebarOpen(paneGrouped, 'left', openMap, 'root:', sampleToolbar, sampleSidebars), false);

	const toggledRoot = togglePaneSidebarMap(paneGrouped, 'left', openMap, 'root:', sampleToolbar, sampleSidebars);
	assert.ok(toggledRoot);
	assert.equal(toggledRoot.viewId, 'v1');
	assert.equal(toggledRoot.next, true);
	assert.equal(isPaneSidebarOpen(paneGrouped, 'left', toggledRoot.nextMap, 'root:', sampleToolbar, sampleSidebars), true);
	// Different keyPrefix stays closed
	assert.equal(isPaneSidebarOpen(paneGrouped, 'left', toggledRoot.nextMap, 'group:g1:', sampleToolbar, sampleSidebars), false);

	// Initial empty closed state
	const init = nextSidebarPresence([paneGrouped], new Map(), false, {
		now: 0,
		durationMs: 170,
		curveName: 'snappy',
		snap: false,
		openMap,
		keyPrefix: 'root:',
		viewToolbars: sampleToolbar,
		viewSidebars: sampleSidebars
	});
	assert.equal(init.changed, false);
	assert.equal(init.animating, false);

	// Open animates from 0 -> 1
	const opening = nextSidebarPresence([paneGrouped], init.next, true, {
		now: 10,
		durationMs: 170,
		curveName: 'snappy',
		snap: false,
		openMap: toggledRoot.nextMap,
		keyPrefix: 'root:',
		viewToolbars: sampleToolbar,
		viewSidebars: sampleSidebars
	});
	assert.equal(opening.animating, true);
	assert.equal(opening.changed, true);
	assert.equal(opening.next.get('p1:left').progress, 0);

	const opened = stepSidebarPresenceMap(opening.next, 400);
	assert.equal(opened.animating, false);
	assert.equal(opened.next.get('p1:left').progress, 1);

	// Close animates to 0 then drops key
	const closing = nextSidebarPresence([paneGrouped], opened.next, true, {
		now: 500,
		durationMs: 170,
		curveName: 'snappy',
		snap: false,
		openMap,
		keyPrefix: 'root:',
		viewToolbars: sampleToolbar,
		viewSidebars: sampleSidebars
	});
	assert.equal(closing.animating, true);
	const closed = stepSidebarPresenceMap(closing.next, 800);
	assert.equal(closed.animating, false);
	assert.equal(closed.next.has('p1:left'), false);
});
