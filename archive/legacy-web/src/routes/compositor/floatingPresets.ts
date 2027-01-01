/**
 * Starting state for `compositorMode: 'floating'` (ADR-0005).
 */

export type FloatingPresetId = 'empty' | 'editor';

export interface FloatingPresetEntry {
	id: FloatingPresetId;
	label: string;
	description: string;
}

export const FLOATING_PRESET_CATALOG: readonly FloatingPresetEntry[] = [
	{
		id: 'empty',
		label: 'Empty desktop',
		description: 'No windows yet — open surfaces from the shell or shortcuts.'
	},
	{
		id: 'editor',
		label: 'Editor window',
		description: 'One centered editor frame to start from.'
	}
];

export function defaultFloatingPreset(): FloatingPresetId {
	return 'editor';
}
