import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDeskConfig, INITIAL_ICONS, INITIAL_TITLES } from '../../../apps/compositor/src/model/app-fixtures.js';
import {
	collectGroupSubtreeIds,
	findPaneById,
	insertTabsIntoConfig,
	locateView
} from '../../../apps/compositor/src/layout/layout-ops.js';
import {
	buildNavTree,
	collectPinnedViewIds,
	filterPinnedNavRows,
	flattenNavRows,
	navMatches
} from '../../../apps/compositor/src/layout/nav-tree.js';

test('findPaneById locates nested tab groups and misses unknown ids', () => {
	const cfg = makeDeskConfig(0);
	assert.equal(findPaneById(cfg.root, 'p-main')?.id, 'p-main');
	assert.equal(findPaneById(cfg.root, 'p-top')?.id, 'p-top');
	assert.equal(findPaneById(cfg.root, 'missing'), null);
});

test('insertTabsIntoConfig appends to a tab bar and can split on an edge', () => {
	const cfg = makeDeskConfig(0);
	assert.equal(insertTabsIntoConfig(cfg, 'p-main', 'tabbar', null, 1, ['v-new'], 'v-new'), true);
	assert.deepEqual(findPaneById(cfg.root, 'p-main').tabs, ['v-main', 'v-new', 'v-notes']);
	assert.equal(findPaneById(cfg.root, 'p-main').activeTabIndex, 1);

	const splitCfg = makeDeskConfig(2);
	assert.equal(insertTabsIntoConfig(splitCfg, 'd3-p1', 'edge', 'right', null, ['d3-extra'], 'd3-extra'), true);
	assert.equal(splitCfg.root.direction, 'horizontal');
	assert.equal(splitCfg.root.views.length, 2);
});

test('locateView prefers the outer config, then nested group layouts', () => {
	const config = makeDeskConfig(0);
	assert.deepEqual(locateView('v-notes', config, {}), { groupId: null, paneId: 'p-main', tabId: 'v-notes' });
	const groupLayouts = {
		'g-1': {
			root: { id: 'gp-1', tabs: ['inner-a', 'inner-b'], activeTabIndex: 0 }
		}
	};
	assert.deepEqual(locateView('inner-b', config, groupLayouts), {
		groupId: 'g-1',
		paneId: 'gp-1',
		tabId: 'inner-b'
	});
	assert.equal(locateView('nope', config, groupLayouts), null);
});

test('collectGroupSubtreeIds walks nested group tabs', () => {
	const groupLayouts = {
		'g-outer': { root: { id: 'gp-o', tabs: ['leaf', 'g-inner'], activeTabIndex: 0 } },
		'g-inner': { root: { id: 'gp-i', tabs: ['deep'], activeTabIndex: 0 } }
	};
	assert.deepEqual([...collectGroupSubtreeIds('g-outer', groupLayouts)].sort(), ['g-inner', 'g-outer']);
});

test('buildNavTree and flattenNavRows keep pane sections, search, and collapse', () => {
	const tree = buildNavTree(makeDeskConfig(0), {}, INITIAL_TITLES, INITIAL_ICONS);
	assert.equal(tree.length, 3);
	assert.equal(tree[0].kind, 'pane');
	assert.equal(tree[0].children[0].viewId, 'v-main');

	const openRows = flattenNavRows(tree, { selectedId: 'v-main' });
	assert.ok(openRows.some((row) => row.viewId === 'v-notes'));
	assert.equal(openRows.find((row) => row.kind === 'pane' && row.depth === 0)?.sectionStart, true);

	const collapsed = flattenNavRows(tree, { collapsed: new Set([tree[0].id]) });
	assert.equal(collapsed.some((row) => row.viewId === 'v-main'), false);

	const searched = flattenNavRows(tree, { search: 'note' });
	assert.equal(searched.some((row) => row.viewId === 'v-notes'), true);
	assert.equal(searched.some((row) => row.viewId === 'v-top'), false);
});

test('pinned nav helpers unique-collect and filter by title', () => {
	const pinConfig = { root: { id: 'p-pin', tabs: ['v-main', 'v-notes'], activeTabIndex: 0 } };
	assert.deepEqual(collectPinnedViewIds(pinConfig), ['v-main', 'v-notes']);
	const rows = filterPinnedNavRows(['v-main', 'v-notes'], INITIAL_TITLES, INITIAL_ICONS, 'note');
	assert.equal(rows.length, 1);
	assert.equal(rows[0].viewId, 'v-notes');
	assert.equal(navMatches(rows[0], 'note'), true);
});
