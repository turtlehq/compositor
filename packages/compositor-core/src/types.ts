// Pure, renderer-agnostic layout core types and constants (ADR-0012).
// Zero DOM, CSS, or Svelte imports so it runs unchanged in Web and svelte-qml.

// A non-empty string used as a stable identifier for a view.
export type Id<T extends string = string> = T extends '' ? never : T;

// Whether a split container lays its children side-by-side or stacked.
export type SplitDirection = 'horizontal' | 'vertical';

// Motion intensity for micro-interactions and animations (see ADR-0006).
// - `full`: structural entry + chrome micro-interactions; smooth programmatic scroll.
// - `reduced`: short token transitions only; no structural keyframes.
// - `none`: transitions/animations off (tab busy spinner exempt).
export type Motion = 'full' | 'reduced' | 'none';

// Semantic tone for a view's tab, driven by the state of the pane's content.
export type ViewTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

// A node that splits its space among two or more children.
export interface SplitConfig {
	direction: SplitDirection;
	// At least two children are required to form a meaningful split.
	views: [NodeConfig, NodeConfig, ...NodeConfig[]];
	// One split-point per gap between views (length === views.length - 1).
	// Each value is a fraction [0, 1] of the container's width or height.
	splitPoints: [number, ...number[]];
}

// A node that holds one or more tabs and shows one at a time.
export interface TabGroupConfig {
	/** Stable pane identity used as the flat-layer key (e.g. Trellis `Pane.id`). Auto-assigned when omitted. */
	id?: Id;

	// At least one tab is required.
	tabs: [Id, ...Id[]];

	// Must be a valid index of the tabs array.
	activeTabIndex: number;

	// When true, the group's tabs cannot be dragged out and other tabs cannot
	// be dropped into it. Persisted through cloneConfig/parseLayoutConfig.
	locked?: boolean;

	/**
	 * Pane grouping (ADR-0020). Omitted or `true` means grouped and shows the
	 * tab bar. `false` means ungrouped: one tab, no tab bar.
	 */
	grouped?: boolean;
}

export type NodeConfig = SplitConfig | TabGroupConfig;

/** How `maximizedView` is presented. */
export type MaximizeMode = 'tab' | 'pane';

export interface LayoutConfig {
	root?: NodeConfig;
	/**
	 * When set with `maximizeMode: 'tab'`, only this tab's body is shown (no tab bar).
	 * With `maximizeMode: 'pane'`, the split subtree for this tab's pane fills the layout
	 * but keeps the tab bar (including nested group tab trees).
	 */
	maximizedView?: Id;
	maximizeMode?: MaximizeMode;
	// Views rendered in detached hosts. Renderers open/close them as this array changes.
	popouts?: Id[];
}

export type Modifier =
	| 'ctrl'
	| 'alt'
	| 'shift'
	| 'ctrl+alt'
	| 'ctrl+shift'
	| 'alt+shift'
	| 'ctrl+alt+shift';

export interface KeyboardShortcut {
	modifier?: Modifier;
	key: string;
}

// Used internally as an entry in nodeParentMap
export type ParentEntry = { parent: SplitConfig; index: number };

export type DropSide = 'top' | 'right' | 'bottom' | 'left';

export type DropTarget =
	| {
			side: DropSide;
			tabIndex?: never;
	  }
	| {
			tabIndex: number;
			side?: never;
	  };

export const DEFAULT_MIN_WIDTH_RATIO = 0.1;
export const DEFAULT_MIN_HEIGHT_RATIO = 0.2;

/** Returns 'side' if the target is a side drop target, or 'tab' if it's a tab drop target. */
export function dropTargetType(target: DropTarget): 'side' | 'tab' {
	return target.side ? 'side' : 'tab';
}

