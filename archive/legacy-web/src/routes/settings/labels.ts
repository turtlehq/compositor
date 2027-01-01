import type { ColorScheme } from '$lib/theme/types.js';
import type { DemoSettings } from '../demoState.svelte.ts';

export const ACTION_CATEGORY_LABELS: Record<string, string> = {
	tab: 'Tabs',
	layout: 'Panes & split',
	system: 'System',
	navigation: 'Navigation',
	editor: 'Editor',
	workspace: 'Workspaces',
	browser: 'Browser'
};

export const COLOR_SCHEME_LABELS: Record<ColorScheme, string> = {
	dark: 'Dark',
	light: 'Light',
	system: 'System'
};

export const MOTION_LABELS: Record<DemoSettings['motion'], string> = {
	full: 'Full',
	reduced: 'Reduced',
	none: 'None'
};

export const TAB_CURVE_LABELS: Record<DemoSettings['tabCurve'], string> = {
	snappy: 'Snappy',
	outExpo: 'Out Expo',
	easeOutCirc: 'Ease out circ',
	softEaseOut: 'Soft ease out',
	easeOutQuint: 'Ease out quint',
	easeInOutCubic: 'Ease in-out cubic',
	quick: 'Quick'
};

export const STYLE_LABELS: Record<DemoSettings['style'], string> = {
	accent: 'Strong accent',
	thin: 'Thin accent',
	border: 'Border only',
	soft: 'Soft fill'
};

export const WORKSPACE_BAR_LABELS: Record<DemoSettings['workspaceBarStyle'], string> = {
	tabs: 'Tabs (icon + name)',
	dots: 'Dots (compact)'
};

export const CLOCK_LABELS: Record<DemoSettings['topBarClockPosition'], string> = {
	trailing: 'Right (status tray)',
	center: 'Center'
};

export const DOT_SHAPE_LABELS: Record<DemoSettings['workspaceDotShape'], string> = {
	square: 'Square',
	round: 'Round'
};

export const SURFACE_MATERIAL_LABELS: Record<DemoSettings['surfaceMaterial'], string> = {
	solid: 'Solid (opaque)',
	glass: 'Frosted glass'
};

export const BASE_BACKDROP_LABELS: Record<DemoSettings['baseBackdrop'], string> = {
	theme: 'Theme darkest',
	aurora: 'Aurora mesh',
	ember: 'Ember glow',
	dusk: 'Dusk mesh',
	mountain: 'Mountain Dusk',
	coastal: 'Coastal Aurora',
	custom: 'Custom image'
};
