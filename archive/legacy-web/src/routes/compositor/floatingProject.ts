// Floating desktop read path (ADR-0005) — pure graph walk.

import type { GraphClient, GraphView } from './graph.js';
import {
	type FloatingDesktopView,
	type FloatingFrameView,
	parseNormalizedRect
} from './floatingTypes.js';
import { surfaceMeta, toSpaceId } from './project.js';

function frameOrder(space: GraphView): string[] {
	const order = space.frameOrder;
	return Array.isArray(order) ? (order as string[]).filter((id) => typeof id === 'string') : [];
}

function surfaceIdForFrame(frame: GraphView): string | null {
	const edge = frame.links.find((l) => 'shows' in l);
	return edge ? edge['shows']! : null;
}

function projectFrame(graph: GraphClient, frameId: string): FloatingFrameView | null {
	const frame = graph.view(frameId);
	if (!frame || frame.archived || frame.type !== 'Frame') return null;
	const surfaceId = surfaceIdForFrame(frame);
	if (!surfaceId) return null;
	const meta = surfaceMeta(graph, surfaceId);
	const rect = parseNormalizedRect(frame);
	return {
		id: frame.id,
		rect,
		z: typeof frame.z === 'number' ? frame.z : 0,
		minimized: Boolean(frame.minimized),
		surfaceId,
		title: meta.title,
		kind: meta.kind,
		projection: meta.projection
	};
}

/** Graph → floating host model; null when space missing or not floating. */
export function projectFloatingDesktop(
	graph: GraphClient,
	spaceId = 'main'
): FloatingDesktopView | null {
	const sid = toSpaceId(spaceId);
	const space = graph.view(sid);
	if (!space || space.archived) return null;
	const mode = typeof space.mode === 'string' ? space.mode : 'tiling';
	if (mode !== 'floating') return null;

	const frames: FloatingFrameView[] = [];
	for (const fid of frameOrder(space)) {
		const view = projectFrame(graph, fid);
		if (view) frames.push(view);
	}
	frames.sort((a, b) => a.z - b.z || a.id.localeCompare(b.id));

	const focused =
		typeof space.focusedFrame === 'string' ? (space.focusedFrame as string) : null;

	return {
		spaceId: sid,
		mode: 'floating',
		frames,
		focusedFrameId: focused
	};
}

export function isFloatingProjectionSeeded(space: GraphView | null): boolean {
	return Boolean(space?.projectionSeeded);
}
