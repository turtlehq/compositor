// Compositor host wedge: the write path (ADR-0037 §4).
//
// Each intent persists as one atomic `applyDelta` op. Same algorithms as
// os-sandbox `lib/layout/ops.mjs`, over the duck-typed client in ./graph.ts.

import type { GraphClient } from './graph.js';
import type { LayoutPresetId } from './layoutPresets.js';
import type { FloatingPresetId } from './floatingPresets.js';
import { seedFloatingPreset } from './floatingOps.js';
import {
	clampOverlayDockWidth,
	collectPaneIds,
	collectTabIds,
	DEFAULT_PIN_OVERLAY_ID,
	DEFAULT_SPACE_ID,
	groupChildSpace,
	OVERLAY_DOCK_DEFAULT_WIDTH,
	projectLayout,
	projectOverlay,
	toSpaceId,
	type OverlayChassis
} from './project.js';

const newId = (prefix: string) => `${prefix}:${crypto.randomUUID().slice(0, 8)}`;
const now = () => new Date().toISOString();

export function axisFor(direction: 'left' | 'right' | 'up' | 'down') {
	return direction === 'left' || direction === 'right' ? 'horizontal' : 'vertical';
}

export function findNodeLocation(graph: GraphClient, spaceId: string, nodeId: string) {
	const space = graph.view(toSpaceId(spaceId));
	if (!space?.root) return null;
	if (space.root === nodeId) return { parentId: null as string | null, index: 0 };

	const walk = (id: string): { parentId: string | null; index: number } | null => {
		const node = graph.view(id);
		if (!node || node.type !== 'Split') return null;
		const children = (node.children as string[]) ?? [];
		const index = children.indexOf(nodeId);
		if (index >= 0) return { parentId: id, index };
		for (const child of children) {
			const found = walk(child);
			if (found) return found;
		}
		return null;
	};
	return walk(space.root as string);
}

// ── Creation ─────────────────────────────────────────────────────────────────

export async function createSpace(
	graph: GraphClient,
	{
		id,
		title = 'Desktop',
		mode = 'tiling',
		root
	}: { id?: string; title?: string; mode?: string; root?: string } = {}
) {
	const sid = id ? toSpaceId(id) : newId('space');
	const existing = graph.list('Space').filter((s) => !s.archived);
	await graph.upsertEntity(sid, 'Space', {
		title,
		order: existing.length,
		active: existing.length === 0,
		mode,
		...(root ? { root } : {})
	});
	return sid;
}

export async function createPane(
	graph: GraphClient,
	paneId: string,
	{ tabs = [], activeTab }: { tabs?: string[]; activeTab?: string } = {}
) {
	await graph.upsertEntity(paneId, 'Pane', {
		tabs: [...tabs],
		activeTab: activeTab ?? tabs[0] ?? null,
		locked: false,
		grouped: true
	});
	return paneId;
}

export async function openSurface(
	graph: GraphClient,
	{
		id,
		kind = 'file',
		title,
		ref = null,
		projection = null
	}: { id: string; kind?: string; title?: string; ref?: string | null; projection?: string | null }
) {
	const surfaceId = id.startsWith('surface:') ? id : `surface:${id}`;
	const existing = graph.view(surfaceId);
	const attrs: Record<string, unknown> = { type: 'Surface', kind };
	if (title !== undefined) attrs['title'] = title;
	if (!existing) attrs['createdAt'] = now();

	const links: { attribute: string; targetEntityId: string }[] = [];
	if (projection) {
		links.push({
			attribute: 'projects',
			targetEntityId: projection.startsWith('projection:') ? projection : `projection:${projection}`
		});
	}
	if (ref) links.push({ attribute: 'ref', targetEntityId: ref });

	await graph.upsertEntity(surfaceId, 'Surface', attrs, links);
	return surfaceId;
}

async function seedEmptyTiling(graph: GraphClient, sid: string) {
	const paneId = `pane:${crypto.randomUUID().slice(0, 6)}`;
	const surfaceId = `surface:${crypto.randomUUID().slice(0, 6)}`;
	await openSurface(graph, {
		id: surfaceId,
		kind: 'file',
		title: 'Untitled',
		projection: 'editor'
	});
	await createPane(graph, paneId, { tabs: [surfaceId], activeTab: surfaceId });
	await graph.upsertEntity(sid, 'Space', { root: paneId });
}

async function seedZedLikeTiling(graph: GraphClient, sid: string) {
	const mk = async (title: string, projection: string) => {
		const surfaceId = `surface:${crypto.randomUUID().slice(0, 6)}`;
		await openSurface(graph, {
			id: surfaceId,
			kind: projection === 'terminal' ? 'terminal' : 'file',
			title,
			projection
		});
		return surfaceId;
	};

	const left = await mk('Untitled', 'editor');
	const right = await mk('Untitled', 'editor');
	const dock = await mk('Terminal', 'terminal');

	const paneL = `pane:${crypto.randomUUID().slice(0, 6)}`;
	const paneR = `pane:${crypto.randomUUID().slice(0, 6)}`;
	const paneDock = `pane:${crypto.randomUUID().slice(0, 6)}`;
	await createPane(graph, paneL, { tabs: [left], activeTab: left });
	await createPane(graph, paneR, { tabs: [right], activeTab: right });
	await createPane(graph, paneDock, { tabs: [dock], activeTab: dock });

	const splitEditors = `split:${crypto.randomUUID().slice(0, 6)}`;
	await graph.upsertEntity(splitEditors, 'Split', {
		direction: 'horizontal',
		children: [paneL, paneR],
		splitPoints: [0.5]
	});

	const splitRoot = `split:${crypto.randomUUID().slice(0, 6)}`;
	await graph.upsertEntity(splitRoot, 'Split', {
		direction: 'vertical',
		children: [splitEditors, paneDock],
		splitPoints: [0.72]
	});

	await graph.upsertEntity(sid, 'Space', { root: splitRoot });
}

async function seedTilingLayoutPreset(graph: GraphClient, sid: string, preset: LayoutPresetId) {
	if (preset === 'empty') {
		await seedEmptyTiling(graph, sid);
		return;
	}
	await seedZedLikeTiling(graph, sid);
}

/** Seed the first pane after the user picks a compositor projection (tiling v1). */
export async function confirmSpaceProjection(
	graph: GraphClient,
	spaceId: string,
	mode = 'tiling',
	layoutPreset: LayoutPresetId | FloatingPresetId = 'zed-like'
) {
	const sid = toSpaceId(spaceId);
	const space = graph.view(sid);
	if (!space) throw new Error(`Unknown space: ${sid}`);
	if (space.root || space.projectionSeeded) return;

	if (mode === 'floating') {
		const preset = layoutPreset === 'empty' || layoutPreset === 'editor'
			? layoutPreset
			: 'editor';
		await seedFloatingPreset(graph, sid, preset);
		return;
	}

	if (mode !== 'tiling') {
		throw new Error(`Unsupported compositor mode: ${mode}`);
	}
	await graph.upsertEntity(sid, 'Space', { mode });
	const tilingPreset =
		layoutPreset === 'empty' || layoutPreset === 'zed-like' ? layoutPreset : 'zed-like';
	await seedTilingLayoutPreset(graph, sid, tilingPreset);
}

// ── Mutations ────────────────────────────────────────────────────────────────

export async function splitPane(
	graph: GraphClient,
	{
		spaceId = DEFAULT_SPACE_ID,
		paneId,
		direction = 'right',
		newPaneId,
		newTabs = []
	}: {
		spaceId?: string;
		paneId: string;
		direction?: 'left' | 'right' | 'up' | 'down';
		newPaneId?: string;
		newTabs?: string[];
	}
) {
	const sid = toSpaceId(spaceId);
	const space = graph.view(sid);
	if (!space) throw new Error(`splitPane: no space ${sid}`);
	const pane = graph.view(paneId);
	if (!pane || pane.type !== 'Pane') throw new Error(`splitPane: no pane ${paneId}`);
	const loc = findNodeLocation(graph, sid, paneId);
	if (!loc) throw new Error(`splitPane: pane ${paneId} not in ${sid}`);

	const npid = newPaneId ?? newId('pane');
	const tabs = [...newTabs];
	const axis = axisFor(direction);
	const first = direction === 'left' || direction === 'up';

	const facts: { e: string; a: string; v: unknown }[] = [
		{ e: npid, a: 'type', v: 'Pane' },
		{ e: npid, a: 'tabs', v: tabs },
		{ e: npid, a: 'activeTab', v: tabs[0] ?? null },
		{ e: npid, a: 'locked', v: false },
		{ e: npid, a: 'grouped', v: true },
		{ e: npid, a: 'createdAt', v: now() }
	];
	const deleteFacts: { e: string; a: string; v: unknown }[] = [];
	const links: { e1: string; a: string; e2: string }[] = [];
	let parentId: string;

	const parent = loc.parentId ? graph.view(loc.parentId) : null;
	if (parent && parent.type === 'Split' && parent.direction === axis) {
		parentId = parent.id;
		const children = [...((parent.children as string[]) ?? [])];
		const at = children.indexOf(paneId);
		children.splice(first ? at : at + 1, 0, npid);
		const points = [...((parent.splitPoints as number[]) ?? [])];
		points.splice(at, 0, 0.5);
		deleteFacts.push(
			{ e: parent.id, a: 'children', v: parent.children ?? [] },
			{ e: parent.id, a: 'splitPoints', v: parent.splitPoints ?? [] }
		);
		facts.push(
			{ e: parent.id, a: 'children', v: children },
			{ e: parent.id, a: 'splitPoints', v: points }
		);
	} else {
		const splitId = newId('split');
		parentId = splitId;
		facts.push(
			{ e: splitId, a: 'type', v: 'Split' },
			{ e: splitId, a: 'direction', v: axis },
			{ e: splitId, a: 'children', v: first ? [npid, paneId] : [paneId, npid] },
			{ e: splitId, a: 'splitPoints', v: [0.5] },
			{ e: splitId, a: 'createdAt', v: now() }
		);
		if (loc.parentId) {
			const grandparent = graph.view(loc.parentId)!;
			const children = [...((grandparent.children as string[]) ?? [])];
			children[loc.index] = splitId;
			deleteFacts.push({ e: grandparent.id, a: 'children', v: grandparent.children ?? [] });
			facts.push({ e: grandparent.id, a: 'children', v: children });
		} else {
			deleteFacts.push({ e: sid, a: 'root', v: space.root });
			facts.push({ e: sid, a: 'root', v: splitId });
		}
	}

	links.push({ e1: npid, a: 'childOf', e2: parentId });
	await graph.applyDelta('addFacts', { facts, links, deleteFacts });
	return { newPaneId: npid, parentId };
}

export async function activateTab(
	graph: GraphClient,
	{ paneId, surfaceId }: { paneId: string; surfaceId: string }
) {
	const pane = graph.view(paneId);
	if (!pane || pane.type !== 'Pane') throw new Error(`activateTab: no pane ${paneId}`);
	if (!((pane.tabs as string[]) ?? []).includes(surfaceId)) {
		throw new Error(`activateTab: ${surfaceId} not in ${paneId}`);
	}
	await graph.applyDelta('addFacts', {
		facts: [{ e: paneId, a: 'activeTab', v: surfaceId }],
		deleteFacts: [{ e: paneId, a: 'activeTab', v: pane.activeTab }]
	});
}

function detachDelta(graph: GraphClient, sid: string, nodeId: string) {
	const loc = findNodeLocation(graph, sid, nodeId);
	if (!loc) throw new Error(`detachDelta: ${nodeId} not in ${sid}`);
	const facts: { e: string; a: string; v: unknown }[] = [{ e: nodeId, a: 'archived', v: true }];
	const deleteFacts: { e: string; a: string; v: unknown }[] = [];

	if (loc.parentId === null) {
		deleteFacts.push({ e: sid, a: 'root', v: nodeId });
		return { facts, deleteFacts, collapsed: null as string | null };
	}

	const parent = graph.view(loc.parentId)!;
	const children = ((parent.children as string[]) ?? []).filter((c) => c !== nodeId);
	const points = [...((parent.splitPoints as number[]) ?? [])];
	if (points.length) points.splice(Math.min(loc.index, points.length - 1), 1);
	deleteFacts.push({ e: parent.id, a: 'children', v: parent.children ?? [] });
	if (parent.splitPoints !== undefined) {
		deleteFacts.push({ e: parent.id, a: 'splitPoints', v: parent.splitPoints });
	}

	let collapsed: string | null = null;
	if (children.length <= 1) {
		const only = children[0] ?? null;
		const ploc = findNodeLocation(graph, sid, parent.id);
		if (!ploc || ploc.parentId === null) {
			deleteFacts.push({ e: sid, a: 'root', v: parent.id });
			if (only) facts.push({ e: sid, a: 'root', v: only });
		} else if (only) {
			const grandparent = graph.view(ploc.parentId)!;
			const gchildren = [...((grandparent.children as string[]) ?? [])];
			gchildren[ploc.index] = only;
			deleteFacts.push({ e: grandparent.id, a: 'children', v: grandparent.children ?? [] });
			facts.push({ e: grandparent.id, a: 'children', v: gchildren });
		}
		facts.push({ e: parent.id, a: 'archived', v: true });
		collapsed = parent.id;
	} else {
		facts.push(
			{ e: parent.id, a: 'children', v: children },
			{ e: parent.id, a: 'splitPoints', v: points }
		);
	}
	return { facts, deleteFacts, collapsed };
}

export async function closeTab(
	graph: GraphClient,
	{
		spaceId = DEFAULT_SPACE_ID,
		paneId,
		surfaceId
	}: { spaceId?: string; paneId: string; surfaceId: string }
) {
	const pane = graph.view(paneId);
	if (!pane || pane.type !== 'Pane') throw new Error(`closeTab: no pane ${paneId}`);
	const tabs = [...((pane.tabs as string[]) ?? [])];
	const at = tabs.indexOf(surfaceId);
	if (at < 0) throw new Error(`closeTab: ${surfaceId} not in ${paneId}`);

	const remaining = tabs.filter((t) => t !== surfaceId);
	if (remaining.length === 0) {
		const { facts, deleteFacts } = detachDelta(graph, toSpaceId(spaceId), paneId);
		await graph.applyDelta('addFacts', { facts, deleteFacts });
		return;
	}

	const active =
		pane.activeTab === surfaceId
			? (remaining[Math.max(0, at - 1)] ?? remaining[0])
			: pane.activeTab;
	await graph.applyDelta('addFacts', {
		facts: [
			{ e: paneId, a: 'tabs', v: remaining },
			{ e: paneId, a: 'activeTab', v: active }
		],
		deleteFacts: [
			{ e: paneId, a: 'tabs', v: pane.tabs ?? [] },
			{ e: paneId, a: 'activeTab', v: pane.activeTab }
		]
	});
}

/** Switch the active space (one op); returns the slide direction. */
export async function switchSpace(graph: GraphClient, id: string) {
	const targetId = toSpaceId(id);
	const spaces = graph
		.list('Space')
		.filter((s) => !s.archived && !s.parentSpace)
		.sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
	const target = spaces.find((s) => s.id === targetId);
	if (!target) throw new Error(`switchSpace: no space ${targetId}`);
	const previous = spaces.find((s) => s.active) ?? null;

	const facts: { e: string; a: string; v: unknown }[] = [];
	const deleteFacts: { e: string; a: string; v: unknown }[] = [];
	for (const space of spaces) {
		const shouldBeActive = space.id === target.id;
		if (Boolean(space.active) === shouldBeActive) continue;
		if (space.active !== undefined) deleteFacts.push({ e: space.id, a: 'active', v: space.active });
		facts.push({ e: space.id, a: 'active', v: shouldBeActive });
	}
	if (facts.length) await graph.applyDelta('addFacts', { facts, deleteFacts });

	const direction =
		previous && previous.id !== target.id
			? Math.sign(Number(target.order ?? 0) - Number(previous.order ?? 0)) || 0
			: 0;
	return { activeSpaceId: target.id, previousSpaceId: previous?.id ?? null, direction };
}

// ── Demo seed ────────────────────────────────────────────────────────────────

/** Seed a two-space demo world so the host renders something real. */
export async function seedDemoGraph(graph: GraphClient) {
	if (graph.list('Space').length > 0) return;

	await openSurface(graph, {
		id: 'surface:editor',
		kind: 'file',
		title: 'App.svelte',
		projection: 'editor',
		ref: 'doc:app-svelte'
	});
	await openSurface(graph, {
		id: 'surface:files',
		kind: 'file',
		title: 'files',
		projection: 'explorer'
	});
	await openSurface(graph, {
		id: 'surface:terminal',
		kind: 'terminal',
		title: 'Terminal',
		projection: 'terminal'
	});
	await openSurface(graph, {
		id: 'surface:preview',
		kind: 'preview',
		title: 'Preview',
		projection: 'preview'
	});

	await createPane(graph, 'pane:p1', {
		tabs: ['surface:editor', 'surface:files'],
		activeTab: 'surface:editor'
	});
	await createPane(graph, 'pane:p2', {
		tabs: ['surface:terminal', 'surface:preview'],
		activeTab: 'surface:terminal'
	});

	await graph.upsertEntity('split:s1', 'Split', {
		direction: 'horizontal',
		children: ['pane:p1', 'pane:p2'],
		splitPoints: [0.55]
	});

	await createSpace(graph, { id: 'main', title: 'Main', root: 'split:s1' });
	await createSpace(graph, { id: 'ops', title: 'Ops', root: 'pane:p3' });
	await createPane(graph, 'pane:p3', { tabs: ['surface:terminal'], activeTab: 'surface:terminal' });
}

// ── Groups (ADR-0001 + ADR-0037 §2) ──────────────────────────────────────────
//
// A group is a `kind: 'group'` Surface whose `ref` → a child Space, i.e. a
// layout within a layout. The child Space carries `parentSpace` so it stays out
// of the desktop pager.

/**
 * Wrap a tab in a group: create a child Space + Pane holding the tab, and
 * replace the tab with a group Surface pointing at the child space. One atomic
 * op — outer pane, group surface, and nested space land together.
 */
export async function wrapTabInGroup(
	graph: GraphClient,
	{
		spaceId = DEFAULT_SPACE_ID,
		paneId,
		surfaceId,
		groupSurfaceId = newId('surface'),
		childSpaceId = newId('space'),
		childPaneId = newId('pane'),
		title = 'Group'
	}: {
		spaceId?: string;
		paneId: string;
		surfaceId: string;
		groupSurfaceId?: string;
		childSpaceId?: string;
		childPaneId?: string;
		title?: string;
	}
) {
	const pane = graph.view(paneId);
	if (!pane || pane.type !== 'Pane') throw new Error(`wrapTabInGroup: no pane ${paneId}`);
	const tabs = [...((pane.tabs as string[]) ?? [])];
	const at = tabs.indexOf(surfaceId);
	if (at < 0) throw new Error(`wrapTabInGroup: ${surfaceId} not in ${paneId}`);

	const nextTabs = [...tabs];
	nextTabs[at] = groupSurfaceId;

	const facts = [
		{ e: childSpaceId, a: 'type', v: 'Space' },
		{ e: childSpaceId, a: 'title', v: title },
		{ e: childSpaceId, a: 'mode', v: 'tiling' },
		{ e: childSpaceId, a: 'active', v: false },
		{ e: childSpaceId, a: 'parentSpace', v: toSpaceId(spaceId) },
		{ e: childSpaceId, a: 'root', v: childPaneId },
		{ e: childPaneId, a: 'type', v: 'Pane' },
		{ e: childPaneId, a: 'tabs', v: [surfaceId] },
		{ e: childPaneId, a: 'activeTab', v: surfaceId },
		{ e: childPaneId, a: 'locked', v: false },
		{ e: childPaneId, a: 'grouped', v: true },
		{ e: childPaneId, a: 'createdAt', v: now() },
		{ e: groupSurfaceId, a: 'type', v: 'Surface' },
		{ e: groupSurfaceId, a: 'kind', v: 'group' },
		{ e: groupSurfaceId, a: 'title', v: title },
		{ e: groupSurfaceId, a: 'createdAt', v: now() },
		{ e: paneId, a: 'tabs', v: nextTabs },
		{ e: paneId, a: 'activeTab', v: groupSurfaceId }
	];
	const deleteFacts = [
		{ e: paneId, a: 'tabs', v: pane.tabs ?? [] },
		{ e: paneId, a: 'activeTab', v: pane.activeTab }
	];
	const links = [{ e1: groupSurfaceId, a: 'ref', e2: childSpaceId }];

	await graph.applyDelta('addFacts', { facts, links, deleteFacts });
	return { groupSurfaceId, childSpaceId, childPaneId, tabs: nextTabs };
}

/** Lift a group's tabs back into its pane and archive the group. One atomic op. */
export async function ungroupTab(
	graph: GraphClient,
	{ paneId, surfaceId }: { paneId: string; surfaceId: string }
) {
	const pane = graph.view(paneId);
	if (!pane || pane.type !== 'Pane') throw new Error(`ungroupTab: no pane ${paneId}`);
	const surface = graph.view(surfaceId);
	if (!surface || surface.kind !== 'group') {
		throw new Error(`ungroupTab: ${surfaceId} is not a group`);
	}
	const childSpaceId = groupChildSpace(graph, surfaceId);
	const childConfig = childSpaceId ? projectLayout(graph, childSpaceId) : null;
	const lifted = childConfig?.root ? collectTabIds(childConfig.root) : [];

	const tabs = [...((pane.tabs as string[]) ?? [])];
	const at = tabs.indexOf(surfaceId);
	if (at < 0) throw new Error(`ungroupTab: ${surfaceId} not in ${paneId}`);
	tabs.splice(at, 1, ...lifted);

	const facts = [
		{ e: surfaceId, a: 'archived', v: true },
		...(childSpaceId ? [{ e: childSpaceId, a: 'archived', v: true }] : []),
		{ e: paneId, a: 'tabs', v: tabs },
		{ e: paneId, a: 'activeTab', v: lifted[0] ?? tabs[Math.max(0, at - 1)] ?? tabs[0] ?? null }
	];
	const deleteFacts = [
		{ e: paneId, a: 'tabs', v: pane.tabs ?? [] },
		{ e: paneId, a: 'activeTab', v: pane.activeTab }
	];

	await graph.applyDelta('addFacts', { facts, deleteFacts });
	return { surfaceId, paneId, tabs, lifted };
}

// ── Pin Overlay & Coalesced Resize Ops (ADR-0011) ────────────────────────────

export async function ensurePinOverlay(graph: GraphClient, id = DEFAULT_PIN_OVERLAY_ID) {
	const existing = graph.view(id);
	if (existing && existing.type === 'Overlay' && !existing.archived) return id;
	await graph.upsertEntity(id, 'Overlay', {
		role: 'pin',
		tabs: [],
		activeTab: null,
		open: false,
		chassis: 'modal',
		dockWidth: OVERLAY_DOCK_DEFAULT_WIDTH
	});
	return id;
}

/**
 * Move `surfaceId` out of `paneId` and into the persistent cross-space pin
 * overlay in one atomic `applyDelta`. Collapses empty source panes/splits.
 */
export async function pinSurface(
	graph: GraphClient,
	{
		spaceId = DEFAULT_SPACE_ID,
		paneId,
		surfaceId,
		overlayId = DEFAULT_PIN_OVERLAY_ID
	}: { spaceId?: string; paneId: string; surfaceId: string; overlayId?: string }
) {
	const pane = graph.view(paneId);
	if (!pane || pane.type !== 'Pane') throw new Error(`pinSurface: no pane ${paneId}`);
	const tabs = [...((pane.tabs as string[]) ?? [])];
	const at = tabs.indexOf(surfaceId);
	if (at < 0) throw new Error(`pinSurface: ${surfaceId} not in ${paneId}`);

	const facts: { e: string; a: string; v: unknown }[] = [];
	const deleteFacts: { e: string; a: string; v: unknown }[] = [];

	const remaining = tabs.filter((t) => t !== surfaceId);
	if (remaining.length === 0) {
		const detached = detachDelta(graph, toSpaceId(spaceId), paneId);
		facts.push(...detached.facts);
		deleteFacts.push(...detached.deleteFacts);
	} else {
		const nextActive =
			pane.activeTab === surfaceId
				? (remaining[Math.max(0, at - 1)] ?? remaining[0])
				: pane.activeTab;
		deleteFacts.push(
			{ e: paneId, a: 'tabs', v: pane.tabs ?? [] },
			{ e: paneId, a: 'activeTab', v: pane.activeTab }
		);
		facts.push(
			{ e: paneId, a: 'tabs', v: remaining },
			{ e: paneId, a: 'activeTab', v: nextActive }
		);
	}

	const existing = graph.view(overlayId);
	if (!existing || existing.type !== 'Overlay' || existing.archived) {
		facts.push(
			{ e: overlayId, a: 'type', v: 'Overlay' },
			{ e: overlayId, a: 'role', v: 'pin' },
			{ e: overlayId, a: 'tabs', v: [surfaceId] },
			{ e: overlayId, a: 'activeTab', v: surfaceId },
			{ e: overlayId, a: 'open', v: true },
			{ e: overlayId, a: 'chassis', v: 'modal' },
			{ e: overlayId, a: 'dockWidth', v: OVERLAY_DOCK_DEFAULT_WIDTH }
		);
	} else {
		const overlayTabs = [...((existing.tabs as string[]) ?? [])];
		if (!overlayTabs.includes(surfaceId)) overlayTabs.push(surfaceId);
		deleteFacts.push(
			{ e: overlayId, a: 'tabs', v: existing.tabs ?? [] },
			{ e: overlayId, a: 'activeTab', v: existing.activeTab ?? null },
			{ e: overlayId, a: 'open', v: Boolean(existing.open) }
		);
		facts.push(
			{ e: overlayId, a: 'tabs', v: overlayTabs },
			{ e: overlayId, a: 'activeTab', v: surfaceId },
			{ e: overlayId, a: 'open', v: true }
		);
	}

	await graph.applyDelta('addFacts', { facts, deleteFacts });
	return projectOverlay(graph, overlayId)!;
}

/**
 * Lift `surfaceId` out of the pin overlay and land it in `targetPaneId` (or a
 * new root pane in `spaceId` when empty). Commits in one atomic `applyDelta`.
 */
export async function unpinSurface(
	graph: GraphClient,
	{
		spaceId = DEFAULT_SPACE_ID,
		targetPaneId,
		surfaceId,
		overlayId = DEFAULT_PIN_OVERLAY_ID
	}: { spaceId?: string; targetPaneId?: string; surfaceId: string; overlayId?: string }
) {
	const sid = toSpaceId(spaceId);
	const space = graph.view(sid);
	if (!space) throw new Error(`unpinSurface: no space ${sid}`);
	const overlay = graph.view(overlayId);
	if (!overlay || overlay.type !== 'Overlay') {
		throw new Error(`unpinSurface: no overlay ${overlayId}`);
	}
	const overlayTabs = [...((overlay.tabs as string[]) ?? [])];
	const at = overlayTabs.indexOf(surfaceId);
	if (at < 0) throw new Error(`unpinSurface: ${surfaceId} not in ${overlayId}`);

	const remaining = overlayTabs.filter((t) => t !== surfaceId);
	const nextOverlayActive =
		overlay.activeTab === surfaceId
			? (remaining[Math.max(0, at - 1)] ?? remaining[0] ?? null)
			: (overlay.activeTab ?? remaining[0] ?? null);
	const nextOpen = remaining.length > 0 ? Boolean(overlay.open) : false;

	const facts: { e: string; a: string; v: unknown }[] = [
		{ e: overlayId, a: 'tabs', v: remaining },
		{ e: overlayId, a: 'activeTab', v: nextOverlayActive },
		{ e: overlayId, a: 'open', v: nextOpen }
	];
	const deleteFacts: { e: string; a: string; v: unknown }[] = [
		{ e: overlayId, a: 'tabs', v: overlay.tabs ?? [] },
		{ e: overlayId, a: 'activeTab', v: overlay.activeTab ?? null },
		{ e: overlayId, a: 'open', v: Boolean(overlay.open) }
	];

	const resolvedPaneId = targetPaneId ?? collectPaneIds(graph, sid)[0];
	const targetPane = resolvedPaneId ? graph.view(resolvedPaneId) : null;
	let landedPaneId: string;

	if (targetPane && targetPane.type === 'Pane') {
		landedPaneId = targetPane.id;
		const destTabs = [...((targetPane.tabs as string[]) ?? [])];
		if (!destTabs.includes(surfaceId)) destTabs.push(surfaceId);
		deleteFacts.push(
			{ e: landedPaneId, a: 'tabs', v: targetPane.tabs ?? [] },
			{ e: landedPaneId, a: 'activeTab', v: targetPane.activeTab }
		);
		facts.push(
			{ e: landedPaneId, a: 'tabs', v: destTabs },
			{ e: landedPaneId, a: 'activeTab', v: surfaceId }
		);
		if (destTabs.length > 1) facts.push({ e: landedPaneId, a: 'grouped', v: true });
	} else {
		landedPaneId = newId('pane');
		facts.push(
			{ e: landedPaneId, a: 'type', v: 'Pane' },
			{ e: landedPaneId, a: 'tabs', v: [surfaceId] },
			{ e: landedPaneId, a: 'activeTab', v: surfaceId },
			{ e: landedPaneId, a: 'locked', v: false },
			{ e: landedPaneId, a: 'grouped', v: true },
			{ e: landedPaneId, a: 'createdAt', v: now() },
			{ e: sid, a: 'root', v: landedPaneId }
		);
		if (space.root !== undefined) {
			deleteFacts.push({ e: sid, a: 'root', v: space.root });
		}
	}

	await graph.applyDelta('addFacts', { facts, deleteFacts });
	return { paneId: landedPaneId, overlay: projectOverlay(graph, overlayId)! };
}

export async function toggleOverlayOpen(
	graph: GraphClient,
	{ open, overlayId = DEFAULT_PIN_OVERLAY_ID }: { open?: boolean; overlayId?: string } = {}
) {
	const existing = graph.view(overlayId);
	if (!existing || existing.type !== 'Overlay') {
		await ensurePinOverlay(graph, overlayId);
		const next = open ?? true;
		await graph.applyDelta('addFacts', {
			facts: [{ e: overlayId, a: 'open', v: next }],
			deleteFacts: [{ e: overlayId, a: 'open', v: false }]
		});
		return next;
	}
	const current = Boolean(existing.open);
	const next = open ?? !current;
	if (next === current) return next;
	await graph.applyDelta('addFacts', {
		facts: [{ e: overlayId, a: 'open', v: next }],
		deleteFacts: [{ e: overlayId, a: 'open', v: current }]
	});
	return next;
}

export async function setOverlayChassis(
	graph: GraphClient,
	{ chassis, overlayId = DEFAULT_PIN_OVERLAY_ID }: { chassis: OverlayChassis; overlayId?: string }
) {
	const existing = graph.view(overlayId);
	if (!existing || existing.type !== 'Overlay') {
		await ensurePinOverlay(graph, overlayId);
	}
	const current = graph.view(overlayId)?.chassis ?? 'modal';
	if (current === chassis) return chassis;
	await graph.applyDelta('addFacts', {
		facts: [{ e: overlayId, a: 'chassis', v: chassis }],
		deleteFacts: [{ e: overlayId, a: 'chassis', v: current }]
	});
	return chassis;
}

export async function setOverlayDockWidth(
	graph: GraphClient,
	{ dockWidth, overlayId = DEFAULT_PIN_OVERLAY_ID }: { dockWidth: number; overlayId?: string }
) {
	const existing = graph.view(overlayId);
	if (!existing || existing.type !== 'Overlay') {
		await ensurePinOverlay(graph, overlayId);
	}
	const clamped = clampOverlayDockWidth(dockWidth);
	const current = graph.view(overlayId)?.dockWidth;
	if (current === clamped) return clamped;
	await graph.applyDelta('addFacts', {
		facts: [{ e: overlayId, a: 'dockWidth', v: clamped }],
		deleteFacts: current !== undefined ? [{ e: overlayId, a: 'dockWidth', v: current }] : []
	});
	return clamped;
}

export async function activateOverlayTab(
	graph: GraphClient,
	{ surfaceId, overlayId = DEFAULT_PIN_OVERLAY_ID }: { surfaceId: string; overlayId?: string }
) {
	const existing = graph.view(overlayId);
	if (!existing || existing.type !== 'Overlay') {
		throw new Error(`activateOverlayTab: no overlay ${overlayId}`);
	}
	const tabs = (existing.tabs as string[]) ?? [];
	if (!tabs.includes(surfaceId)) {
		throw new Error(`activateOverlayTab: ${surfaceId} not in ${overlayId}`);
	}
	if (existing.activeTab === surfaceId) return surfaceId;
	await graph.applyDelta('addFacts', {
		facts: [{ e: overlayId, a: 'activeTab', v: surfaceId }],
		deleteFacts: [{ e: overlayId, a: 'activeTab', v: existing.activeTab ?? null }]
	});
	return surfaceId;
}

/**
 * Commit a coalesced split resize (called once on pointerup / equalize).
 */
export async function resizeSplit(
	graph: GraphClient,
	{ splitId, splitPoints }: { splitId: string; splitPoints: number[] }
) {
	const split = graph.view(splitId);
	if (!split || split.type !== 'Split') throw new Error(`resizeSplit: no split ${splitId}`);
	const children = (split.children as string[]) ?? [];
	if (splitPoints.length !== Math.max(0, children.length - 1)) {
		throw new Error(
			`resizeSplit: expected ${Math.max(0, children.length - 1)} splitPoints, got ${splitPoints.length}`
		);
	}
	await graph.applyDelta('addFacts', {
		facts: [{ e: splitId, a: 'splitPoints', v: [...splitPoints] }],
		deleteFacts:
			split.splitPoints !== undefined ? [{ e: splitId, a: 'splitPoints', v: split.splitPoints }] : []
	});
	return [...splitPoints];
}
