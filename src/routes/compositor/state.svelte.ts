// Compositor host wedge: the reactive bridge.
//
// One store owns the graph client, re-derives the LayoutConfig + view metadata
// on every durable mutation (ADR-0037 §3), and exposes the layout intents the
// shell chrome calls (ADR-0037 §4). The engine stays stateless: it receives a
// projected LayoutConfig, never the graph.

import type { LayoutConfig } from '$lib/types.js';
import { createGraphClient, type GraphClient } from './graph.js';
import { createTrellisGraphClient } from './transport.js';
import {
	DEFAULT_SPACE_ID,
	collectPaneIds,
	projectGroupLayouts,
	projectLayout,
	projectOverlay,
	projectSpaceTrack,
	projectViewsDeep,
	type OverlayState,
	type SpaceTrack,
	type ViewMeta
} from './project.js';
import {
	activateOverlayTab,
	activateTab,
	closeTab,
	createSpace,
	confirmSpaceProjection,
	openSurface,
	pinSurface,
	resizeSplit,
	seedDemoGraph,
	setOverlayChassis,
	setOverlayDockWidth,
	splitPane,
	switchSpace,
	toggleOverlayOpen,
	ungroupTab,
	unpinSurface,
	wrapTabInGroup
} from './ops.js';

export type PaneDirection = 'left' | 'right' | 'up' | 'down';

/**
 * Where the graph lives. `?graph=<url>` wins for quick switching; otherwise
 * `VITE_TURTLE_GRAPH_URL`. Unset → the in-memory client with a seeded demo.
 */
function resolveGraphUrl(): string | null {
	if (typeof location !== 'undefined') {
		const fromQuery = new URLSearchParams(location.search).get('graph');
		if (fromQuery) return fromQuery;
	}
	const fromEnv = import.meta.env['VITE_TURTLE_GRAPH_URL'];
	return typeof fromEnv === 'string' && fromEnv ? fromEnv : null;
}

function wantsSeed(): boolean {
	if (typeof location === 'undefined') return false;
	return new URLSearchParams(location.search).get('seed') === '1';
}

export class CompositorStore {
	readonly graph: GraphClient;
	readonly graphUrl: string | null;
	readonly usingTransport: boolean;
	config = $state<LayoutConfig | null>(null);
	viewsMeta = $state<ViewMeta[]>([]);
	/** horizon-layout's nested-group map: `{ [groupSurfaceId]: LayoutConfig }`. */
	groupLayouts = $state<Record<string, LayoutConfig>>({});
	/** Persistent cross-space pin overlay (ADR-0011). */
	overlay = $state<OverlayState | null>(null);
	spaces = $state<SpaceTrack[]>([]);
	activeSpaceId = $state(DEFAULT_SPACE_ID);
	slideDirection = $state<-1 | 0 | 1>(0);

	constructor() {
		const url = resolveGraphUrl();
		this.graphUrl = url;
		this.usingTransport = Boolean(url);
		this.graph = url
			? createTrellisGraphClient({
					baseUrl: url,
					agentId: 'agent:compositor',
					sessionId: crypto.randomUUID()
				})
			: createGraphClient();

		const graph = this.graph;
		graph.onMutation(() => this.rebuild());

		// Seed only the throwaway in-memory world (or a real graph on explicit
		// `?seed=1`); never write demo data into a live graph by default.
		void (async () => {
			await graph.connect?.();
			if (!url || wantsSeed()) await seedDemoGraph(graph);
			this.rebuild();
		})();
	}

	rebuild() {
		const active = this.spaces.find((s) => s.active);
		const spaceId = active?.id ?? this.activeSpaceId;
		this.config = projectLayout(this.graph, spaceId);
		this.groupLayouts = projectGroupLayouts(this.graph, spaceId);
		this.overlay = projectOverlay(this.graph);
		this.viewsMeta = projectViewsDeep(this.graph, spaceId);
		this.spaces = projectSpaceTrack(this.graph);
		const activeNow = this.spaces.find((s) => s.active);
		if (activeNow) this.activeSpaceId = activeNow.id;
	}

	/** First leaf pane of the active space — the wedge's focus target. */
	get primaryPaneId(): string | null {
		return collectPaneIds(this.graph, this.activeSpaceId)[0] ?? null;
	}

	async split(direction: PaneDirection) {
		const paneId = this.primaryPaneId;
		if (!paneId) return;
		const surfaceId = `surface:${crypto.randomUUID().slice(0, 6)}`;
		await openSurface(this.graph, {
			id: surfaceId,
			kind: 'file',
			title: 'Untitled',
			projection: 'editor'
		});
		await splitPane(this.graph, {
			spaceId: this.activeSpaceId,
			paneId,
			direction,
			newTabs: [surfaceId]
		});
	}

	async closeActiveTab() {
		const paneId = this.primaryPaneId;
		if (!paneId) return;
		const pane = this.graph.view(paneId);
		const surfaceId = pane?.activeTab;
		if (typeof surfaceId === 'string') {
			await closeTab(this.graph, { spaceId: this.activeSpaceId, paneId, surfaceId });
		}
	}

	async activate(surfaceId: string) {
		const paneId = this.primaryPaneId;
		if (!paneId) return;
		await activateTab(this.graph, { paneId, surfaceId });
	}

	/** Wrap the active tab in a nested group (one op). */
	async group() {
		const paneId = this.primaryPaneId;
		if (!paneId) return;
		const surfaceId = this.graph.view(paneId)?.activeTab;
		if (typeof surfaceId !== 'string') return;
		await wrapTabInGroup(this.graph, { spaceId: this.activeSpaceId, paneId, surfaceId });
	}

	/** Lift the active group's tabs back into the pane (one op). */
	async ungroup() {
		const paneId = this.primaryPaneId;
		if (!paneId) return;
		const surfaceId = this.graph.view(paneId)?.activeTab;
		if (typeof surfaceId !== 'string') return;
		if (this.graph.view(surfaceId)?.kind !== 'group') return;
		await ungroupTab(this.graph, { paneId, surfaceId });
	}

	async switchTo(id: string) {
		const result = await switchSpace(this.graph, id);
		this.slideDirection = result.direction as -1 | 0 | 1;
	}

	async addSpace() {
		const id = await createSpace(this.graph, { title: `Desktop ${this.spaces.length + 1}` });
		await this.switchTo(id);
	}

	async confirmProjection(mode = 'tiling', layoutPreset = 'zed-like' as const) {
		await confirmSpaceProjection(this.graph, this.activeSpaceId, mode, layoutPreset);
		this.rebuild();
	}

	async pinActive() {
		const paneId = this.primaryPaneId;
		if (!paneId) return;
		const surfaceId = this.graph.view(paneId)?.activeTab;
		if (typeof surfaceId !== 'string') return;
		await pinSurface(this.graph, { spaceId: this.activeSpaceId, paneId, surfaceId });
	}

	async unpinActive() {
		const surfaceId = this.overlay?.activeTab;
		if (!surfaceId) return;
		await unpinSurface(this.graph, { spaceId: this.activeSpaceId, surfaceId });
	}

	async toggleOverlay() {
		await toggleOverlayOpen(this.graph);
	}

	async toggleOverlayChassis() {
		const next = this.overlay?.chassis === 'dock' ? 'modal' : 'dock';
		await setOverlayChassis(this.graph, { chassis: next });
	}

	async setOverlayDockWidth(dockWidth: number) {
		await setOverlayDockWidth(this.graph, { dockWidth });
	}

	async activateOverlayTab(surfaceId: string) {
		await activateOverlayTab(this.graph, { surfaceId });
	}

	async resizeSplit(splitId: string, splitPoints: number[]) {
		await resizeSplit(this.graph, { splitId, splitPoints });
	}
}
