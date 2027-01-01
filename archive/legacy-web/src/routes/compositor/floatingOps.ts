// Floating desktop write path (ADR-0005 wedge).

import type { GraphClient } from './graph.js';
import type { FloatingPresetId } from './floatingPresets.js';
import { DEFAULT_EDITOR_FRAME, type NormalizedRect } from './floatingTypes.js';
import { toSpaceId } from './project.js';

const newId = (prefix: string) => `${prefix}:${crypto.randomUUID().slice(0, 8)}`;
const now = () => new Date().toISOString();

async function openSurface(
	graph: GraphClient,
	{
		id,
		kind = 'file',
		title,
		projection = null
	}: { id: string; kind?: string; title?: string; projection?: string | null }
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
	await graph.upsertEntity(surfaceId, 'Surface', attrs, links);
	return surfaceId;
}

export async function createFrame(
	graph: GraphClient,
	spaceId: string,
	{
		frameId,
		rect,
		surfaceId,
		z,
		focus = true
	}: {
		frameId?: string;
		rect: NormalizedRect;
		surfaceId: string;
		z?: number;
		focus?: boolean;
	}
): Promise<string> {
	const sid = toSpaceId(spaceId);
	const space = graph.view(sid);
	if (!space) throw new Error(`createFrame: unknown space ${sid}`);
	const fid = frameId ?? newId('frame');
	const order = Array.isArray(space.frameOrder) ? [...(space.frameOrder as string[])] : [];
	const nextZ = z ?? order.length;
	await graph.upsertEntity(
		fid,
		'Frame',
		{
			x: rect.x,
			y: rect.y,
			w: rect.w,
			h: rect.h,
			z: nextZ,
			minimized: false,
			createdAt: now()
		},
		[{ attribute: 'shows', targetEntityId: surfaceId }]
	);
	if (!order.includes(fid)) order.push(fid);
	await graph.upsertEntity(sid, 'Space', {
		frameOrder: order,
		...(focus ? { focusedFrame: fid } : {})
	});
	return fid;
}

async function seedFloatingEmpty(graph: GraphClient, sid: string) {
	await graph.upsertEntity(sid, 'Space', {
		mode: 'floating',
		frameOrder: [],
		focusedFrame: null,
		projectionSeeded: true
	});
}

async function seedFloatingEditor(graph: GraphClient, sid: string) {
	const surfaceId = `surface:${crypto.randomUUID().slice(0, 6)}`;
	await openSurface(graph, {
		id: surfaceId,
		kind: 'file',
		title: 'Untitled',
		projection: 'editor'
	});
	await graph.upsertEntity(sid, 'Space', {
		mode: 'floating',
		frameOrder: [],
		focusedFrame: null
	});
	await createFrame(graph, sid, {
		rect: DEFAULT_EDITOR_FRAME,
		surfaceId,
		z: 0,
		focus: true
	});
	await graph.upsertEntity(sid, 'Space', { projectionSeeded: true });
}

export async function seedFloatingPreset(
	graph: GraphClient,
	spaceId: string,
	preset: FloatingPresetId
) {
	const sid = toSpaceId(spaceId);
	if (preset === 'empty') {
		await seedFloatingEmpty(graph, sid);
		return;
	}
	await seedFloatingEditor(graph, sid);
}
