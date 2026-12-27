/** How windows are arranged on a desktop (not the same as Surface `projection:` links). */

export type CompositorMode =
	| 'tiling'
	| 'floating'
	| 'scroll-tiling'
	| 'canvas'
	| 'filegraph'
	| 'custom';

export interface CompositorModeEntry {
	id: CompositorMode;
	label: string;
	description: string;
	/** Human reference (e.g. Niri, Drift) for disabled cards. */
	reference?: string;
	enabled: boolean;
}

export const COMPOSITOR_MODE_CATALOG: readonly CompositorModeEntry[] = [
	{
		id: 'tiling',
		label: 'Tiling',
		description: 'Split panes and tab groups — the default Horizon layout engine.',
		enabled: true
	},
	{
		id: 'floating',
		label: 'Floating',
		description: 'Stacked overlapping windows you drag and resize freely.',
		reference: 'Traditional WM',
		enabled: true
	},
	{
		id: 'scroll-tiling',
		label: 'Scrollable tiling',
		description: 'One column or row of tiles; scroll or swipe to reach off-screen windows.',
		reference: 'Niri-style',
		enabled: false
	},
	{
		id: 'canvas',
		label: 'Infinite canvas',
		description: 'Pan and zoom across a boundless surface; windows live at arbitrary positions.',
		reference: 'Drift-style',
		enabled: false
	},
	{
		id: 'filegraph',
		label: 'Filegraph',
		description: 'Semantic graph canvas for files and links as first-class spatial objects.',
		reference: 'Filegraph',
		enabled: false
	},
	{
		id: 'custom',
		label: 'Design your own',
		description: 'Compose a projection from primitives — layout rules, hosts, and bindings.',
		enabled: false
	}
];

const MODE_SET = new Set<string>(COMPOSITOR_MODE_CATALOG.map((e) => e.id));

export function isCompositorMode(value: unknown): value is CompositorMode {
	return typeof value === 'string' && MODE_SET.has(value);
}

export function defaultCompositorMode(): CompositorMode {
	return 'tiling';
}
