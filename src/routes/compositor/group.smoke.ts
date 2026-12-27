/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- bun-run smoke; the in-memory client is enough here.
// Group smoke: `bun src/routes/compositor/group.smoke.ts`.
//
// Exercises the graph-backed group model: wrap a tab in a group (one op),
// project the nested groupLayouts map, keep child spaces out of the pager,
// nest a second level, then ungroup both and restore.

import { createGraphClient } from './graph.js';
import {
	projectGroupLayouts,
	projectLayout,
	projectSpaceTrack,
	projectViewsDeep
} from './project.js';
import { seedDemoGraph, ungroupTab, wrapTabInGroup } from './ops.js';

const g = createGraphClient();
await seedDemoGraph(g);

const before = projectLayout(g, 'main');
if (!before?.root?.views) throw new Error(`seed layout wrong: ${JSON.stringify(before)}`);

const paneId = 'pane:p1';
const active = g.view(paneId).activeTab;
if (active !== 'surface:editor') throw new Error(`active tab: ${active}`);

// 1. wrap the active tab in a group — one op
const opsBefore = g.opCount();
const res = await wrapTabInGroup(g, { spaceId: 'main', paneId, surfaceId: active });
if (g.opCount() !== opsBefore + 1)
	throw new Error(`wrap was not one op (${g.opCount() - opsBefore})`);

const after = projectLayout(g, 'main');
const pane = after.root.views.find((v) => v.tabs.includes(res.groupSurfaceId));
if (!pane) throw new Error('group tab missing from the pane');
if (pane.tabs.includes(active)) throw new Error('original tab was not replaced');
if (pane.activeTabIndex !== pane.tabs.indexOf(res.groupSurfaceId))
	throw new Error('group tab not active');

// 2. the nested layout projects under the group surface id
let groups = projectGroupLayouts(g, 'main');
if (!groups[res.groupSurfaceId]) throw new Error('L1 group layout missing');
if (groups[res.groupSurfaceId].root.tabs?.[0] !== active) throw new Error('L1 content wrong');

// 3. deep views reach the nested tab and mark the group
let deep = projectViewsDeep(g, 'main');
if (!deep.some((v) => v.id === active)) throw new Error('deep views missed the nested tab');
if (!deep.find((v) => v.id === res.groupSurfaceId)?.isGroup)
	throw new Error('group meta not marked');

// 4. the child space is a nested layout, not a desktop
if (projectSpaceTrack(g).some((s) => s.id === res.childSpaceId)) {
	throw new Error('L1 child space leaked into the pager');
}

// 5. deep nesting: wrap the tab inside the L1 child pane too
const childPane1 = g.view(res.childSpaceId).root;
const opsBeforeDeep = g.opCount();
const l2 = await wrapTabInGroup(g, {
	spaceId: res.childSpaceId,
	paneId: childPane1,
	surfaceId: active
});
if (g.opCount() !== opsBeforeDeep + 1) throw new Error('deep wrap was not one op');

groups = projectGroupLayouts(g, 'main');
if (!groups[res.groupSurfaceId]) throw new Error('L1 group lost after deep wrap');
if (!groups[l2.groupSurfaceId]) throw new Error('L2 group missing from groupLayouts');
if (groups[l2.groupSurfaceId].root.tabs?.[0] !== active) throw new Error('L2 content wrong');
if (groups[res.groupSurfaceId].root.tabs?.[0] !== l2.groupSurfaceId) {
	throw new Error(
		`L1 should hold the L2 group tab: ${JSON.stringify(groups[res.groupSurfaceId].root)}`
	);
}

deep = projectViewsDeep(g, 'main');
if (!deep.some((v) => v.id === l2.groupSurfaceId))
	throw new Error('deep views missed the L2 group');
if (!deep.some((v) => v.id === active)) throw new Error('deep views missed the innermost tab');
if (projectSpaceTrack(g).some((s) => s.id === l2.childSpaceId)) {
	throw new Error('L2 child space leaked into the pager');
}

// 6. ungroup L2 (inside the child space), then L1 — each one op
const opsBeforeUngroup2 = g.opCount();
await ungroupTab(g, { paneId: childPane1, surfaceId: l2.groupSurfaceId });
if (g.opCount() !== opsBeforeUngroup2 + 1) throw new Error('L2 ungroup was not one op');
if (projectGroupLayouts(g, 'main')[l2.groupSurfaceId])
	throw new Error('L2 still projects after ungroup');

const opsBeforeUngroup1 = g.opCount();
await ungroupTab(g, { paneId, surfaceId: res.groupSurfaceId });
if (g.opCount() !== opsBeforeUngroup1 + 1) throw new Error('L1 ungroup was not one op');

const restored = projectLayout(g, 'main');
const pane2 = restored.root.views.find((v) => v.tabs.includes(active));
if (!pane2) throw new Error('tab not restored after ungroup');
if (pane2.tabs.includes(res.groupSurfaceId)) throw new Error('group tab not removed');
if (g.view(res.groupSurfaceId)?.archived !== true) throw new Error('group surface not archived');
if (projectGroupLayouts(g, 'main')[res.groupSurfaceId])
	throw new Error('group layout still projects');

console.log('group smoke: ok');
process.exit(0);
