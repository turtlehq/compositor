import type { Id, LayoutConfig } from '$lib/types.js';
import { parseLayoutConfig } from '$lib/utils.js';
import { DEFAULT_EDITOR_FRAME, type NormalizedRect } from './compositor/floatingTypes.js';
import type { FloatingPresetId } from './compositor/floatingPresets.js';
import {
	PENDING_WORKSPACE_CONFIG,
	type Workspace
} from './demoState.svelte.ts';

export interface FloatingFrameState {
	id: string;
	rect: NormalizedRect;
	z: number;
	/** Pane tree inside this floating window (tabs/splits like tiling). */
	layout: LayoutConfig;
	activeView?: Id;
	/** Fill the floating desktop host (window chrome only). */
	hostMaximized?: boolean;
}

export function newFloatingFrameId(): string {
	return `frame:${crypto.randomUUID().slice(0, 8)}`;
}

export function layoutWithSingleTab(viewId: Id): LayoutConfig {
	return { root: { tabs: [viewId], activeTabIndex: 0 } };
}

/** Migrate persisted frames that only stored `surfaceViewId`. */
export function normalizeFloatingFrame(
	raw: Record<string, unknown>,
	key: string
): FloatingFrameState | null {
	const rect = raw['rect'];
	if (!rect || typeof rect !== 'object') return null;
	const r = rect as Record<string, unknown>;
	let layout: LayoutConfig;
	try {
		if (raw['layout']) {
			layout = parseLayoutConfig(raw['layout']);
		} else {
			const surfaceViewId = String(raw['surfaceViewId'] ?? 'editor') as Id;
			layout = layoutWithSingleTab(surfaceViewId);
		}
	} catch {
		return null;
	}
	if (!layout.root) {
		const surfaceViewId = String(raw['surfaceViewId'] ?? 'editor') as Id;
		layout = layoutWithSingleTab(surfaceViewId);
	}
	const activeView =
		typeof raw['activeView'] === 'string'
			? (raw['activeView'] as Id)
			: layout.root && 'tabs' in layout.root
				? layout.root.tabs[layout.root.activeTabIndex]
				: undefined;
	return {
		id: typeof raw['id'] === 'string' ? raw['id'] : key,
		rect: {
			x: Number(r['x'] ?? 0),
			y: Number(r['y'] ?? 0),
			w: Number(r['w'] ?? 0.4),
			h: Number(r['h'] ?? 0.35)
		},
		z: Number(raw['z'] ?? 0),
		layout,
		activeView,
		hostMaximized: raw['hostMaximized'] === true
	};
}

export function initFloatingWorkspace(
	ws: Workspace,
	preset: FloatingPresetId,
	resolveView: (preset: FloatingPresetId) => { viewId: Id } | null
): void {
	ws.compositorMode = 'floating';
	ws.floatingPreset = preset;
	ws.projectionSetupComplete = true;
	ws.config = PENDING_WORKSPACE_CONFIG;
	ws.activeView = undefined;
	ws.groupLayouts = {};
	ws.frameOrder = [];
	ws.frames = {};
	ws.focusedFrameId = null;

	if (preset === 'empty') return;

	const surface = resolveView(preset);
	if (!surface) return;
	const fid = newFloatingFrameId();
	const layout = layoutWithSingleTab(surface.viewId);
	ws.frames[fid] = {
		id: fid,
		rect: { ...DEFAULT_EDITOR_FRAME },
		z: 0,
		layout,
		activeView: surface.viewId
	};
	ws.frameOrder = [fid];
	ws.focusedFrameId = fid;
}

export function isFloatingWorkspace(ws: Workspace): boolean {
	return ws.compositorMode === 'floating' && ws.projectionSetupComplete !== false;
}

function ensureFloatingFields(ws: Workspace): void {
	ws.frameOrder ??= [];
	ws.frames ??= {};
	if (ws.focusedFrameId === undefined) ws.focusedFrameId = null;
}

export function raiseFrame(ws: Workspace, frameId: string): void {
	ensureFloatingFields(ws);
	const frames = ws.frames!;
	const order = ws.frameOrder!;
	if (!frames[frameId]) return;
	const maxZ = Math.max(0, ...Object.values(frames).map((f) => f.z));
	frames[frameId].z = maxZ + 1;
	ws.frameOrder = [...order.filter((id) => id !== frameId), frameId];
	ws.focusedFrameId = frameId;
}

export function removeFrame(ws: Workspace, frameId: string): void {
	ensureFloatingFields(ws);
	const frames = ws.frames!;
	if (!frames[frameId]) return;
	delete frames[frameId];
	ws.frameOrder = ws.frameOrder!.filter((id) => id !== frameId);
	if (ws.focusedFrameId === frameId) {
		ws.focusedFrameId = ws.frameOrder[ws.frameOrder.length - 1] ?? null;
	}
}

export function addFloatingFrame(
	ws: Workspace,
	viewId: Id,
	rect: NormalizedRect = DEFAULT_EDITOR_FRAME
): string {
	ensureFloatingFields(ws);
	const frames = ws.frames!;
	const order = ws.frameOrder!;
	const fid = newFloatingFrameId();
	const maxZ = Math.max(-1, ...Object.values(frames).map((f) => f.z));
	const z = maxZ + 1;
	const layout = layoutWithSingleTab(viewId);
	frames[fid] = { id: fid, rect: { ...rect }, z, layout, activeView: viewId };
	ws.frameOrder = [...order, fid];
	ws.focusedFrameId = fid;
	return fid;
}

export function cycleFloatingFocus(ws: Workspace, delta: 1 | -1): void {
	ensureFloatingFields(ws);
	const order = ws.frameOrder!;
	if (order.length === 0) return;
	const idx = ws.focusedFrameId ? order.indexOf(ws.focusedFrameId) : -1;
	const start = idx >= 0 ? idx : 0;
	const next = (start + delta + order.length) % order.length;
	const id = order[next];
	if (id) raiseFrame(ws, id);
}
