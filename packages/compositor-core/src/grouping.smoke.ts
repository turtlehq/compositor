// ADR-0020 pane grouping helpers, persistence, and ungrouped drop fork.
import assert from 'node:assert/strict';
import {
	cloneConfig,
	commitDropHover,
	computeDropHover,
	computeLayoutRects,
	createLayoutHandle,
	isPaneGrouped,
	leavePaneGroup,
	parseLayoutConfig,
	togglePaneGrouping,
	validateConfig,
	type LayoutConfig,
	type TabGroupConfig
} from './index.ts';

const grouped: TabGroupConfig = { id: 'p-a', tabs: ['a'], activeTabIndex: 0 };
const ungrouped: TabGroupConfig = { id: 'p-b', tabs: ['b'], activeTabIndex: 0, grouped: false };
assert.equal(isPaneGrouped(grouped), true);
assert.equal(isPaneGrouped(ungrouped), false);

const parsed = parseLayoutConfig({
	root: { id: 'p-b', tabs: ['b'], activeTabIndex: 0, grouped: false }
});
assert.equal((parsed.root as TabGroupConfig).grouped, false);
const roundTrip = cloneConfig(parsed);
assert.equal((roundTrip.root as TabGroupConfig).grouped, false);

const views = new Map<string, object>([
	['a', {}],
	['b', {}]
]);
validateConfig({ root: grouped }, views);
validateConfig({ root: ungrouped }, views);
assert.throws(() =>
	validateConfig(
		{ root: { id: 'p-x', tabs: ['a', 'b'], activeTabIndex: 0, grouped: false } },
		views
	)
);

const oneTab: LayoutConfig = { root: { id: 'p-a', tabs: ['a'], activeTabIndex: 0 } };
const hidden = togglePaneGrouping(oneTab, 'p-a', { paneWidth: 400, paneHeight: 300 });
assert.ok(hidden);
assert.equal((hidden!.root as TabGroupConfig).grouped, false);
const shown = togglePaneGrouping(hidden!, 'p-a', { paneWidth: 400, paneHeight: 300 });
assert.ok(shown);
assert.equal(isPaneGrouped(shown!.root as TabGroupConfig), true);

const multi: LayoutConfig = { root: { id: 'p-main', tabs: ['a', 'b'], activeTabIndex: 0 } };
const dissolved = togglePaneGrouping(multi, 'p-main', { paneWidth: 800, paneHeight: 400 });
assert.ok(dissolved);
assert.equal((dissolved!.root as { views: unknown[] }).views.length, 2);
assert.equal(isPaneGrouped((dissolved!.root as { views: TabGroupConfig[] }).views[0]), true);

const left = leavePaneGroup(
	{ root: { id: 'p-main', tabs: ['a', 'b'], activeTabIndex: 1 } },
	'p-main',
	{ paneWidth: 800, paneHeight: 400 }
);
assert.ok(left);
assert.equal((left!.root as { views: TabGroupConfig[] }).views.length, 2);

const rightUngrouped: TabGroupConfig = {
	id: 'p-right',
	tabs: ['c'],
	activeTabIndex: 0,
	grouped: false
};
const leftMulti: TabGroupConfig = { id: 'p-left', tabs: ['a', 'b'], activeTabIndex: 0 };
const solved = computeLayoutRects(
	{ direction: 'horizontal', views: [leftMulti, rightUngrouped], splitPoints: [0.5] },
	{ width: 806, height: 400 },
	{ gap: 6, minPaneW: 180, minPaneH: 120 }
);
const hover = computeDropHover({
	panes: solved.paneList,
	sourceTabGroup: leftMulti,
	dragMode: 'tab',
	dragTabCount: 1,
	panePadding: 0,
	borderWidth: 1,
	tabBarHeight: 28,
	gap: 6,
	minPaneW: 180,
	minPaneH: 120,
	canDropSide: () => true,
	point: { x: 600, y: 200 }
});
assert.ok(hover);
assert.equal(hover!.kind, 'edge');

const groupedRight: TabGroupConfig = { id: 'p-right', tabs: ['c'], activeTabIndex: 0 };
const groupedSolved = computeLayoutRects(
	{ direction: 'horizontal', views: [leftMulti, groupedRight], splitPoints: [0.5] },
	{ width: 806, height: 400 },
	{ gap: 6, minPaneW: 180, minPaneH: 120 }
);
const merge = computeDropHover({
	panes: groupedSolved.paneList,
	sourceTabGroup: leftMulti,
	dragMode: 'tab',
	dragTabCount: 1,
	panePadding: 0,
	borderWidth: 1,
	tabBarHeight: 28,
	gap: 6,
	minPaneW: 180,
	minPaneH: 120,
	canDropSide: () => true,
	point: { x: 600, y: 200 }
});
assert.ok(merge);
assert.equal(merge!.kind, 'center');

const joinCfg: LayoutConfig = {
	root: {
		direction: 'horizontal',
		views: [
			{ id: 'p-left', tabs: ['a'], activeTabIndex: 0 },
			{ id: 'p-right', tabs: ['c'], activeTabIndex: 0, grouped: false }
		],
		splitPoints: [0.5]
	}
};
const dest = (joinCfg.root as { views: TabGroupConfig[] }).views[1]!;
const source = (joinCfg.root as { views: TabGroupConfig[] }).views[0]!;
const joinHover = computeDropHover({
	panes: computeLayoutRects(joinCfg.root, { width: 806, height: 400 }, { gap: 6, minPaneW: 180, minPaneH: 120 })
		.paneList,
	sourceTabGroup: source,
	dragMode: 'tab',
	dragTabCount: 1,
	panePadding: 0,
	borderWidth: 1,
	tabBarHeight: 28,
	gap: 6,
	minPaneW: 180,
	minPaneH: 120,
	canDropSide: () => true,
	point: { x: 600, y: 200 }
});
assert.ok(joinHover);
assert.equal(joinHover!.kind, 'edge');
const committed = commitDropHover({
	config: joinCfg,
	source,
	hover: joinHover!,
	tabIds: ['a'],
	activeTabId: 'a'
});
assert.equal(committed.committed, true);
assert.equal(dest.grouped, false);

let handleConfig: LayoutConfig = { root: { tabs: ['term'], activeTabIndex: 0 } };
const handle = createLayoutHandle({
	getConfig: () => handleConfig,
	setConfig: (next) => {
		handleConfig = next;
	},
	getActiveTabId: () => 'term',
	closeTab: () => {}
});
handle.toggleActivePaneGroup();
assert.equal((handleConfig.root as TabGroupConfig).grouped, false);
assert.equal(typeof (handleConfig.root as TabGroupConfig).id, 'string');

console.log('grouping.smoke: ok');
