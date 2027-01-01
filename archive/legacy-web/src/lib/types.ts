import type { Snippet } from 'svelte';
import type { Id, KeyboardShortcut, SplitConfig, TabGroupConfig, ViewTone } from './core/types.ts';

export type * from './core/types.ts';

// Everything HorizonLayout needs to know about a single panel's content.
export interface View {
	title: string;
	// Semantic tone; colours the tab's icon, badge and active accent.
	// Default: 'accent'.
	tone?: ViewTone;
	// When true the icon slot renders a spinner (e.g. a running process).
	busy?: boolean;
	// Optional short badge rendered in the tab — a count or a compact label.
	badge?: string | number;
	// Optional icon rendered inside the tab, to the left of the title.
	icon?: Snippet;
	// The panel body. Rendered inside the active tab's content area.
	snippet: Snippet;
	// Optional controls rendered inside the tab, to the right of the title
	// (e.g. a close button or a badge).
	tabControls?: Snippet<[Id]>[];
	// When false, the built-in close button is hidden even if `onCloseTab` is
	// provided. Default true. Has no effect without `onCloseTab`.
	closable?: boolean;
	// When true, the pane toolbar is suppressed when this view is active.
	hideToolbar?: boolean;
	// When true, this tab hosts a nested layout (a "group"). Its active edge uses
	// a neutral colour so the nested tab reads as the truly-active one.
	isGroup?: boolean;
}

// A single action triggered by one or more equivalent key combinations.
export interface KeyboardControl<T> {
	shortcuts: KeyboardShortcut[];
	action: (data: T, event: KeyboardEvent) => void;
}

// Controls passed to HorizonLayout. Both arrays are optional; omit either
// to keep the built-in defaults for that category.
export interface KeyboardControls {
	splitControls?: KeyboardControl<{ config: SplitConfig; index: number }>[];
	tabGroupControls?: KeyboardControl<TabGroupConfig>[];
}
