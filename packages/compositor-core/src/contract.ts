// Typed visual contract for the Horizon flat layout (ADR-0009, ADR-0012).
// Renderer-agnostic: zero DOM, CSS, or Svelte imports so QML can consume the same numbers.
// Human-readable companion: docs/artifacts/horizon-contract/anatomy_aid.html

import {
	computeLayoutRects,
	contentRectForPane,
	type ContentRectOptions,
	type PaneRect,
	type Rect,
	type RectSolverOptions,
	type ResizerRect
} from './rectSolver.ts';
import {
	LAYOUT_DURATION_MS,
	RETIRE_DURATION_MS,
	SHAKE_DURATION_MS,
	TAB_DURATION_MS,
	TAB_EXIT_DURATION_MS,
	TAB_FLIP_THRESHOLD_PX,
	GHOST_CLEANUP_GRACE_MS,
	GHOST_LERP_SPEED
} from './motion.ts';
import type { Id, LayoutConfig, NodeConfig, SplitDirection } from './types.ts';

/** Stable version of the fixture + geometry contract. Bump on breaking changes. */
export const CONTRACT_VERSION = 1;

// ── Numeric tokens ──────────────────────────────────────────────────────────

export const LAYOUT_TOKENS = {
	/** Outer padding of a layout stage and inner padding of a pane card (px). */
	pad: 6,
	/** Radius of a tab, content well, and the base layer (px). */
	radius: 4,
	/** Radius of a pane card: radius + pad. */
	radiusLayer2: 10,
	/** Radius of the workspace card: radius + 2 * pad. */
	radiusLayer1: 16,
	/** Hairline border width on cards (px). */
	borderWidth: 1,
	/** Gap between tabs / mini-card controls (px). */
	tabGap: 4,
	/** Height of a tab / mini-card button (px). */
	tabH: 28,
	/** Max width of a tab before ellipsis (px). */
	tabMaxWidth: 168,
	/** Width of the overflow fade mask at one edge (px). */
	tabFadeSize: 58,
	/** Close button box inside a tab (px). */
	closeSize: 16,
	/** Chrome icon box (px) and stroke width. */
	iconSize: 12,
	iconStroke: 2,
	/** Minimum leaf pane size in an outer layout (px). */
	minPaneW: 180,
	minPaneH: 120,
	/** Minimum leaf pane size inside a nested group (px). */
	groupMinW: 140,
	groupMinH: 96,
	/** Minimum ratio floor for a split point. */
	minRatio: 0.1,
	/** Pointer travel before a tab/group drag begins (px). */
	dragThreshold: 4,
	/** Resizer hit thickness used by the shared core (mock spans gap + 2*4 = 14px). */
	resizerHitSize: 12,
	/** Drop edge band ratio over the content rect. */
	dropEdgeRatio: 0.25,
	/** Vertical wheel accumulator throttle for tab switching (ms). */
	wheelThrottleMs: 95
} as const;

/**
 * Default mock/app settings locked by the user (2026-12-28). The standalone mock
 * mirrors this object in `DEFAULT_SETTINGS`; fixtures still declare their own
 * motion/material explicitly so golden captures stay pinned.
 */
export const DEFAULT_APP_SETTINGS = {
	reflowMode: 'clip',
	easingMode: 'expo',
	springResponse: 0.4,
	springDamping: 1.0,
	tabEasingMode: 'snappy',
	tabDurMs: 170,
	slowMo: false,
	fadeOffsetMode: 'old',
	collapseInactiveTabs: true,
	blurPx: 40,
	scrimPct: 0,
	backdrop: 'mountain',
	material: 'glass',
	rim: 'lit'
} as const;

export const MOTION_TOKENS = {
	/** Spatial reflow duration (ms). */
	layoutDurationMs: LAYOUT_DURATION_MS,
	/** Local tab motion duration (ms). */
	tabDurationMs: TAB_DURATION_MS,
	/** Retiring pane ghost fade duration (ms). */
	retireDurationMs: RETIRE_DURATION_MS,
	/** Closing tab clone duration (ms): round(tabDuration * 0.8). */
	tabExitDurationMs: TAB_EXIT_DURATION_MS,
	/** Min sibling shift before tab FLIP animates (px). */
	tabFlipThresholdPx: TAB_FLIP_THRESHOLD_PX,
	/** Cleanup grace after fallback timers (ms). */
	ghostCleanupGraceMs: GHOST_CLEANUP_GRACE_MS,
	/** Blocked-action shake translate duration (ms, mock reference: sin(t·π·6)·6·(1−t)). */
	shakeTranslateMs: 280,
	/** Danger ring hold on a blocked pane (ms). */
	shakeRingMs: 360,
	/** Core cleanup budget for shake/error state (ms). */
	shakeBudgetMs: SHAKE_DURATION_MS,
	/** Shake amplitude (px, peak). */
	shakeAmplitudePx: 6,
	/** Drop ghost exponential smoothing speed (1/s). */
	ghostLerpSpeed: GHOST_LERP_SPEED,
	/** Retiring pane ghost end scale. */
	retireEndScale: 0.96,
	/** Closing tab clone end scale. */
	tabExitEndScale: 0.86,
	/** Entering tab start scale and offset (px). */
	tabEnterStartScale: 0.88,
	tabEnterOffsetXPx: -6,
	/** Easing control points. */
	easeLayout: [0.16, 1, 0.3, 1],
	easeTab: [0.2, 0, 0, 1],
	/** Spring presets as response (s) / damping ratio. */
	springLayout: { response: 0.26, damping: 1.0 },
	springTab: { response: 0.17, damping: 1.0 },
	springRubber: { response: 0.32, damping: 0.78 }
} as const;

// ── Object model: layers, entities, z-order ─────────────────────────────────

export type LayerId =
	| 'L0.root'
	| 'L1.workspace'
	| 'L2.pane'
	| 'L3.content'
	| 'view-layer'
	| 'resizer-layer'
	| 'overlay-layer'
	| 'pin-overlay';

export interface LayerSpec {
	id: LayerId;
	/** DOM stacking role (low → high). */
	z: number;
	/** What owns pointer events on this layer. */
	pointerEvents: 'none' | 'auto' | 'children' | 'capture-root';
	/** Expected visual children (entity names). */
	children: readonly string[];
	notes: string;
}

export const LAYER_STACK: readonly LayerSpec[] = [
	{
		id: 'L0.root',
		z: 0,
		pointerEvents: 'auto',
		children: ['StatusBar', 'WorkspaceCard'],
		notes: 'Full-bleed darkest surface, no radius, no border. Carries root chrome.'
	},
	{
		id: 'L1.workspace',
		z: 1,
		pointerEvents: 'children',
		children: ['LayoutStage', 'PinOverlay'],
		notes: 'Rounded workspace card (radius 16, border 1) holding the active desk stage.'
	},
	{
		id: 'L2.pane',
		z: 2,
		pointerEvents: 'auto',
		children: ['PaneCard[border+padding]', 'TabBar'],
		notes: 'Keyed pane card, radius 10, 1px border, pad 6, gap 6.'
	},
	{
		id: 'L3.content',
		z: 3,
		pointerEvents: 'children',
		children: ['ViewHost'],
		notes: 'Content well radius 4, inset 7px from pane edges; ViewHost sits above it.'
	},
	{
		id: 'view-layer',
		z: 4,
		pointerEvents: 'auto',
		children: ['ViewHost', 'RetiringGhost'],
		notes: 'Flat keyed layer; view hosts survive splits/moves. Ghost is pointer-transparent.'
	},
	{
		id: 'resizer-layer',
		z: 5,
		pointerEvents: 'auto',
		children: ['Resizer'],
		notes: 'Gutters are visually silent; resizer hit band owns pointer + dblclick.'
	},
	{
		id: 'overlay-layer',
		z: 10,
		pointerEvents: 'none',
		children: ['DropGhost', 'RetiringPaneGhost'],
		notes: 'Passing overlays only: shadows and hints allowed here.'
	},
	{
		id: 'pin-overlay',
		z: 50,
		pointerEvents: 'auto',
		children: ['PinScrim', 'PinChassis', 'PinResizer'],
		notes: 'Persistent pinned tab host, modal scrim in modal mode; dock mode reserves width.'
	}
];

export type EntityId =
	| 'Surface'
	| 'Pane'
	| 'TabGroup'
	| 'Tab'
	| 'ViewHost'
	| 'Resizer'
	| 'RetiringGhost'
	| 'DropGhost'
	| 'PinOverlay';

export interface EntitySpec {
	id: EntityId;
	layer: LayerId;
	/** Data attributes / state keys that drive its appearance. */
	states: readonly string[];
	geometry: string;
}

export const ENTITIES: readonly EntitySpec[] = [
	{ id: 'Surface', layer: 'L0.root', states: ['material:solid|glass', 'rim:hairline|lit'], geometry: 'viewport' },
	{ id: 'Pane', layer: 'L2.pane', states: ['focused', 'containsFocus', 'shakeError', 'clipping'], geometry: 'solver PaneRect' },
	{ id: 'TabGroup', layer: 'L2.pane', states: ['locked', 'grouped', 'activeIsGroup'], geometry: 'PaneRect (state container)' },
	{ id: 'Tab', layer: 'L2.pane', states: ['active', 'collapsed', 'dragSource', 'hover', 'entering', 'exiting'], geometry: 'flex row: max 168×28, gap 4' },
	{ id: 'ViewHost', layer: 'L3.content', states: ['visible', 'focused', 'sliding'], geometry: 'contentRectForPane' },
	{ id: 'Resizer', layer: 'resizer-layer', states: ['active'], geometry: 'gutters ±4px = 14px mock / 12px core' },
	{ id: 'RetiringGhost', layer: 'overlay-layer', states: ['fading'], geometry: 'last pane rect, scale→0.96' },
	{ id: 'DropGhost', layer: 'overlay-layer', states: ['tab-slot|split', 'blocked'], geometry: 'target half / full pane rect' },
	{ id: 'PinOverlay', layer: 'pin-overlay', states: ['open', 'modal|dock', 'resizingDock'], geometry: '75% centered modal or 380px right dock' }
];

/** Visual state matrix: rest / hover / focus / dragging / blocked visual delta. */
export interface StateStyle {
	surface: string;
	border: string;
	text: string;
	extra?: string;
}

export const VISUAL_STATES: Readonly<Record<string, StateStyle>> = {
	'tab.rest': { surface: 'transparent', border: 'borderSubtle', text: 'muted' },
	'tab.hover': { surface: 'layer3Hover', border: 'borderHover', text: 'fg', extra: 'close opacity 1' },
	'tab.active': { surface: 'pill(tabActiveBg)', border: 'transparent', text: 'fg', extra: 'close opacity 1' },
	'tab.dragSource': { surface: 'transparent', border: 'accent dashed', text: 'muted', extra: 'opacity 0.32' },
	'tab.collapsed': { surface: 'transparent', border: 'borderSubtle', text: 'muted', extra: '28×28 icon only, close hidden' },
	'pane.rest': { surface: 'layer2', border: 'borderLayer2', text: 'fg', extra: 'body backdrop brightness 0.88' },
	'pane.focused': { surface: 'layer2', border: 'frame 75%', text: 'fg' },
	'pane.containsFocus': { surface: 'layer2', border: 'frame 62%', text: 'fg' },
	'pane.shakeError': { surface: 'layer2', border: 'danger', text: 'fg', extra: 'danger 1px ring for 360ms, 280ms shake' },
	'resizer.rest': { surface: 'transparent', border: 'none', text: 'n/a', extra: 'handle opacity 0' },
	'resizer.active': { surface: 'accent', border: 'none', text: 'n/a', extra: '2×28 handle opacity 1' },
	'dropGhost.split': { surface: 'accent 16%', border: 'accent 1.5px', text: 'fg', extra: 'overlay shadow' },
	'dropGhost.blocked': { surface: 'danger 16%', border: 'danger dashed', text: 'danger', extra: 'label "min size"' }
} as const;

/** Typography roles used by the mock chrome. */
export const TEXT_ROLES = {
	tabTitle: { size: 12, weight: 500, lineHeight: 'normal' },
	tabActive: { size: 12, weight: 500 },
	overflowCounter: { size: 11, weight: 600, numeric: 'tabular' },
	viewSizeLabel: { size: 13, weight: 500 },
	dropGhostLabel: { size: 11, weight: 600 },
	appBase: { size: 12, weight: 400, family: 'ui-sans-serif, system-ui' }
} as const;

// ── Fixtures ────────────────────────────────────────────────────────────────

export type FixtureIcon =
	| 'pane'
	| 'code'
	| 'term'
	| 'doc'
	| 'layers'
	| 'pin'
	| 'dock'
	| 'floatWin';

export interface FixtureView {
	title: string;
	icon?: FixtureIcon;
	text?: string;
}

export interface FixtureMotion {
	/** `full` animates; `reduced` skips structural reflow; `instant` is rest-only. */
	preset: 'full' | 'reduced' | 'instant';
	reflowMode: 'clip' | 'scale' | 'instant';
	easing: 'spring' | 'expo' | 'quint' | 'inout' | 'back';
	springResponse: number;
	springDamping: number;
	tabEasing: 'expo' | 'quint' | 'inout' | 'back' | 'snappy';
	tabDurMs: number;
}

export type FixtureAction =
	| { type: 'switchTab'; paneId: string; index: number }
	| { type: 'closeTab'; paneId: string; viewId: string }
	| { type: 'splitRight'; paneId: string }
	| { type: 'pinOpen' }
	| { type: 'pinDock' };

export interface FixtureEvent {
	atMs: number;
	action: FixtureAction;
	/** Optional label shown on the contact sheet. */
	label?: string;
}

export interface HorizonFixture {
	fixture: string;
	version: number;
	viewport: { w: number; h: number };
	/** Plain LayoutConfig; tab ids reference keys in `views`. */
	layout: LayoutConfig;
	views: Record<string, FixtureView>;
	regions: { paneIds: string[]; labels: Record<string, string> };
	motion: FixtureMotion;
	material?: { mode: 'solid' | 'glass'; rim: 'hairline' | 'lit' };
	/** Present only when the fixture is a motion sequence. */
	sequence?: FixtureEvent[];
	/** Frame times (ms) captured as golden keyframes. */
	keyframes?: number[];
	guides?: boolean;
}

/** Effective motion config resolved from a fixture preset. */
export function resolveFixtureMotion(motion: FixtureMotion): FixtureMotion {
	if (motion.preset === 'instant') {
		return { ...motion, reflowMode: 'instant', tabDurMs: 0 };
	}
	if (motion.preset === 'reduced') {
		// ADR-0006 / ADR-0010: reduced keeps local token transitions at short duration,
		// skips structural reflow loops.
		return { ...motion, reflowMode: 'instant', tabDurMs: Math.min(motion.tabDurMs, 80) };
	}
	return { ...motion };
}

// ── Deterministic fixture geometry ──────────────────────────────────────────

export interface FixtureGeometry {
	workspaceCard: Rect;
	stage: Rect;
	panes: Array<Rect & { id: Id; path: string; depth: number }>;
	resizers: Array<Rect & { id: string; direction: SplitDirection; ratio: number }>;
	content: Array<Rect & { paneId: Id }>;
}

/**
 * Pure geometry for a fixture viewport. `viewport` is the L1 workspace-card
 * border box (1px border on each edge); stage coordinates are relative to the
 * workspace card.
 */
export function computeFixtureGeometry(
	fixture: Pick<HorizonFixture, 'viewport' | 'layout'>,
	opts: RectSolverOptions & ContentRectOptions = {}
): FixtureGeometry {
	const { w, h } = fixture.viewport;
	const border = opts.borderWidth !== undefined ? opts.borderWidth : LAYOUT_TOKENS.borderWidth;
	const stage: Rect = {
		x: border,
		y: border,
		w: Math.max(0, w - border * 2),
		h: Math.max(0, h - border * 2)
	};
	const solved = computeLayoutRects(fixture.layout.root as NodeConfig | undefined, {
		width: stage.w,
		height: stage.h
	}, {
		gap: LAYOUT_TOKENS.pad,
		outerPadding: LAYOUT_TOKENS.pad,
		minPaneW: LAYOUT_TOKENS.minPaneW,
		minPaneH: LAYOUT_TOKENS.minPaneH,
		resizerHitSize: LAYOUT_TOKENS.resizerHitSize,
		...opts
	});

	const panes = solved.paneList.map((p) => ({
		id: p.id,
		path: p.path,
		depth: p.depth,
		x: p.x + stage.x,
		y: p.y + stage.y,
		w: p.w,
		h: p.h
	}));
	const resizers = solved.resizers.map((r: ResizerRect) => ({
		id: r.id,
		direction: r.direction,
		ratio: r.ratio,
		x: r.x + stage.x,
		y: r.y + stage.y,
		w: r.w,
		h: r.h
	}));
	const content = solved.paneList.map((p: PaneRect) => {
		const c = contentRectForPane(p, {
			panePadding: LAYOUT_TOKENS.pad,
			borderWidth: LAYOUT_TOKENS.borderWidth,
			tabBarHeight: p.config.grouped === false ? 0 : LAYOUT_TOKENS.tabH,
			headerGap: LAYOUT_TOKENS.pad,
			...opts
		});
		return { paneId: p.id, x: c.x + stage.x, y: c.y + stage.y, w: c.w, h: c.h };
	});

	return {
		workspaceCard: { x: 0, y: 0, w, h },
		stage,
		panes,
		resizers,
		content
	};
}
