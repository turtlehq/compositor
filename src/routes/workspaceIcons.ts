/** Lucide-backed workspace (desktop) tab icons — app layer only. */

import type { IconName } from '$lib/icons/iconCatalog.js';

export const WORKSPACE_ICON_IDS = [
	'home',
	'layout-grid',
	'monitor',
	'layers',
	'briefcase',
	'sparkles'
] as const;

export type WorkspaceIconId = (typeof WORKSPACE_ICON_IDS)[number];

/** Map workspace icon ids to shared `<Icon name />` catalog keys. */
export const WORKSPACE_ICON_NAMES: Record<WorkspaceIconId, IconName> = {
	home: 'house',
	'layout-grid': 'layout-grid',
	monitor: 'monitor',
	layers: 'layers',
	briefcase: 'briefcase',
	sparkles: 'sparkles'
};

export function isWorkspaceIconId(value: unknown): value is WorkspaceIconId {
	return typeof value === 'string' && (WORKSPACE_ICON_IDS as readonly string[]).includes(value);
}

/** Default icon from workspace name when no explicit `icon` is stored. */
export function defaultWorkspaceIconId(name: string): WorkspaceIconId {
	const trimmed = name.trim();
	const lower = trimmed.toLowerCase();
	if (lower === 'home') return 'home';
	if (lower === 'demo') return 'sparkles';
	if (/^desktop\s+\d+$/i.test(trimmed)) return 'layout-grid';
	return 'monitor';
}

export function resolveWorkspaceIconId(ws: {
	name: string;
	icon?: WorkspaceIconId;
}): WorkspaceIconId {
	return ws.icon ?? defaultWorkspaceIconId(ws.name);
}

export function cycleWorkspaceIconId(current: WorkspaceIconId): WorkspaceIconId {
	const i = WORKSPACE_ICON_IDS.indexOf(current);
	const next = i < 0 ? 0 : (i + 1) % WORKSPACE_ICON_IDS.length;
	return WORKSPACE_ICON_IDS[next]!;
}
