// Compositor host wedge: the read path (ADR-0037 §3).
//
// `projectLayout` is a pure graph → LayoutConfig projection. It is the same
// algorithm as os-sandbox `lib/layout/project.mjs`, over the duck-typed client
// in ./graph.ts, so it runs unchanged in the WebView.

import type {
	Id,
	LayoutConfig,
	NodeConfig,
	SplitConfig,
	TabGroupConfig,
	ViewTone
} from '$lib/types.js';
import type { GraphClient, GraphView } from './graph.js';

export const DEFAULT_SPACE_ID = 'space:main';
export const DEFAULT_PIN_OVERLAY_ID = 'overlay:pin';
export const OVERLAY_DOCK_MIN_WIDTH = 260;
export const OVERLAY_DOCK_MAX_WIDTH = 720;
export const OVERLAY_DOCK_DEFAULT_WIDTH = 380;

export type OverlayChassis = 'modal' | 'dock';

export interface OverlayState {
	id: string;
	role: string;
	tabs: Id[];
	activeTab: Id | null;
	open: boolean;
	chassis: OverlayChassis;
	dockWidth: number;
}

export function clampOverlayDockWidth(width: unknown): number {
	const num = typeof width === 'number' && Number.isFinite(width) ? width : OVERLAY_DOCK_DEFAULT_WIDTH;
	return Math.min(Math.max(Math.round(num), OVERLAY_DOCK_MIN_WIDTH), OVERLAY_DOCK_MAX_WIDTH);
}

/** graph → OverlayState for the persistent cross-space pin overlay (ADR-0011). */
export function projectOverlay(
	graph: GraphClient,
	id = DEFAULT_PIN_OVERLAY_ID
): OverlayState | null {
	const node = graph.view(id);
	if (!node || node.archived || node.type !== 'Overlay') return null;
	const tabs = Array.isArray(node.tabs)
		? (node.tabs.filter((t) => typeof t === 'string') as Id[])
		: [];
	const rawActive = typeof node.activeTab === 'string' ? (node.activeTab as Id) : null;
	const activeTab = rawActive && tabs.includes(rawActive) ? rawActive : (tabs[0] ?? null);
	return {
		id: node.id,
		role: typeof node.role === 'string' ? node.role : 'pin',
		tabs,
		activeTab,
		open: Boolean(node.open),
		chassis: node.chassis === 'dock' ? 'dock' : 'modal',
		dockWidth: clampOverlayDockWidth(node.dockWidth)
	};
}

export function toSpaceId(id = 'main'): string {
	return id.startsWith('space:') ? id : `space:${id}`;
}

function normalizeSplitPoints(points: unknown, viewCount: number): number[] {
	const gaps = Math.max(0, viewCount - 1);
	const out = Array.isArray(points) ? (points as number[]).slice(0, gaps) : [];
	while (out.length < gaps) out.push((out.length + 1) / viewCount);
	return out.map((p) => (typeof p === 'number' && p > 0 && p < 1 ? p : 0.5));
}

function buildNode(graph: GraphClient, id: string): NodeConfig | null {
	const node = graph.view(id);
	if (!node || node.archived) return null;

	if (node.type === 'Split') {
		const children = ((node.children as string[]) ?? []).filter(
			(c) => graph.view(c)?.archived !== true
		);
		const views = children
			.map((c) => buildNode(graph, c))
			.filter((v): v is NodeConfig => v !== null);
		if (views.length === 0) return null;
		if (views.length === 1) return views[0]!;
		return {
			direction: node.direction === 'vertical' ? 'vertical' : 'horizontal',
			views,
			splitPoints: normalizeSplitPoints(node.splitPoints, views.length)
		} as unknown as SplitConfig;
	}

	if (node.type === 'Pane') {
		const tabs = ((node.tabs as string[]) ?? []).filter((t) => typeof t === 'string') as Id[];
		if (tabs.length === 0) return null;
		const active = typeof node.activeTab === 'string' ? (node.activeTab as Id) : null;
		const index = active ? tabs.indexOf(active) : 0;
		return {
			id: id as Id,
			tabs,
			activeTabIndex: index >= 0 ? index : 0,
			locked: Boolean(node.locked),
			...(node.grouped === false ? { grouped: false } : {})
		} as unknown as TabGroupConfig;
	}

	return null;
}

/** graph → LayoutConfig for one space, or null when the space is empty. */
export function projectLayout(graph: GraphClient, id = 'main'): LayoutConfig | null {
	const sid = toSpaceId(id);
	const space = graph.view(sid);
	if (!space) return null;
	if (!space.root) return null;

	const root = buildNode(graph, space.root as string);
	if (!root) return null;
	return {
		root,
		maximizedView:
			typeof space.maximizedSurface === 'string' ? (space.maximizedSurface as Id) : undefined
	};
}

export interface ViewMeta {
	id: string;
	title: string;
	tone?: ViewTone;
	busy?: boolean;
	badge?: string | number;
	kind?: string;
	ref?: string | null;
	projection?: string | null;
	isGroup?: boolean;
}

function linkTarget(view: GraphView | null, attribute: string): string | null {
	const edge = view?.links.find((l) => attribute in l);
	return edge ? edge[attribute]! : null;
}

export function collectTabIds(node: NodeConfig): string[] {
	const ids: string[] = [];
	const walk = (n: NodeConfig) => {
		const group = n as TabGroupConfig;
		if (Array.isArray(group.tabs)) {
			ids.push(...group.tabs);
			return;
		}
		for (const child of (n as SplitConfig).views ?? []) walk(child);
	};
	walk(node);
	return ids;
}

/** Metadata for one tab id, resolved from its Surface entity. */
export function surfaceMeta(graph: GraphClient, viewId: string): ViewMeta {
	const surface = graph.view(viewId);
	if (!surface) return { id: viewId, title: viewId };
	return {
		id: viewId,
		title: typeof surface.title === 'string' ? surface.title : viewId,
		tone: surface.tone as ViewTone | undefined,
		busy: Boolean(surface.busy),
		badge: surface.badge as string | number | undefined,
		kind: typeof surface.kind === 'string' ? surface.kind : undefined,
		ref: linkTarget(surface, 'ref'),
		projection: linkTarget(surface, 'projects'),
		isGroup: surface.kind === 'group'
	};
}

/** Tab metadata for the bound LayoutConfig (the host supplies the snippet). */
export function projectViews(graph: GraphClient, id = 'main'): ViewMeta[] {
	const config = projectLayout(graph, id);
	if (!config?.root) return [];
	return collectTabIds(config.root).map((viewId) => surfaceMeta(graph, viewId));
}

/** Every leaf Pane id in a space, in document order. */
export function collectPaneIds(graph: GraphClient, id = 'main'): string[] {
	const space = graph.view(toSpaceId(id));
	const ids: string[] = [];
	const walk = (nodeId: string) => {
		const node = graph.view(nodeId);
		if (!node || node.archived) return;
		if (node.type === 'Pane') {
			ids.push(nodeId);
			return;
		}
		if (node.type === 'Split') for (const child of (node.children as string[]) ?? []) walk(child);
	};
	if (space?.root) walk(space.root as string);
	return ids;
}

export interface SpaceTrack {
	id: string;
	title: string;
	order: number;
	active: boolean;
	mode: string;
	/** False until `confirmSpaceProjection` sets a layout root. */
	projectionSetupComplete: boolean;
	windowCount: number;
}

/** The child Space a group Surface points at (`kind: 'group'`, `ref` → Space). */
export function groupChildSpace(graph: GraphClient, surfaceId: string): string | null {
	const surface = graph.view(surfaceId);
	if (surface?.kind !== 'group') return null;
	const edge = surface.links.find((l) => 'ref' in l);
	return edge ? edge['ref']! : null;
}

/**
 * Nested group layouts — horizon-layout's `groupLayouts` map (ADR-0001). A tab
 * whose Surface has `kind: 'group'` and `ref` → a child Space projects that
 * Space's tree. Recurses into child spaces, so groups nested inside groups are
 * all present in one flat `{ [groupSurfaceId]: LayoutConfig }` map (the shape
 * the engine's prop expects). A `visited` guard stops cycles.
 */
export function projectGroupLayouts(graph: GraphClient, id = 'main'): Record<string, LayoutConfig> {
	const out: Record<string, LayoutConfig> = {};
	const visited = new Set<string>();
	const visit = (spaceId: string) => {
		if (visited.has(spaceId)) return;
		visited.add(spaceId);
		const config = projectLayout(graph, spaceId);
		if (!config?.root) return;
		for (const viewId of collectTabIds(config.root)) {
			const child = groupChildSpace(graph, viewId);
			if (!child) continue;
			const inner = projectLayout(graph, child);
			if (inner) out[viewId] = inner;
			visit(child);
		}
	};
	visit(id);
	return out;
}

/** View metadata for a space, every nested group space, and the pin overlay. */
export function projectViewsDeep(
	graph: GraphClient,
	id = 'main',
	overlayId = DEFAULT_PIN_OVERLAY_ID
): ViewMeta[] {
	const ids = new Set<string>();
	const root = projectLayout(graph, id);
	if (root?.root) for (const tabId of collectTabIds(root.root)) ids.add(tabId);
	for (const [surfaceId, config] of Object.entries(projectGroupLayouts(graph, id))) {
		ids.add(surfaceId);
		if (!config.root) continue;
		for (const tabId of collectTabIds(config.root)) ids.add(tabId);
	}
	const overlay = projectOverlay(graph, overlayId);
	if (overlay) {
		for (const tabId of overlay.tabs) ids.add(tabId);
	}
	return [...ids].map((viewId) => surfaceMeta(graph, viewId));
}

/** Ordered pager track (ADR-0024) — one row per top-level space. */
export function projectSpaceTrack(graph: GraphClient): SpaceTrack[] {
	const spaces = graph
		.list('Space')
		// Group child spaces (`parentSpace`) are nested layouts, not desktops.
		.filter((s) => !s.archived && !s.parentSpace)
		.sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0) || a.id.localeCompare(b.id));
	const active = spaces.find((s) => s.active) ?? spaces[0] ?? null;
	return spaces.map((space, index) => {
		const mode = typeof space.mode === 'string' ? space.mode : 'tiling';
		const floating = mode === 'floating';
		const frameIds = floating && Array.isArray(space.frameOrder)
			? (space.frameOrder as string[])
			: [];
		const projectionSetupComplete = floating
			? Boolean(space.projectionSeeded)
			: Boolean(space.root);
		const windowCount = floating
			? frameIds.length
			: space.root
				? collectPaneIds(graph, space.id).length
				: 0;
		return {
			id: space.id,
			title: typeof space.title === 'string' ? space.title : space.id,
			order: Number(space.order ?? index),
			active: space.id === active?.id,
			mode,
			projectionSetupComplete,
			windowCount
		};
	});
}
