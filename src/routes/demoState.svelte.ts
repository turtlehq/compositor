import { browser } from '$app/environment';
import type { Id, LayoutConfig, Motion } from '$lib/types.js';
import type { ShortcutChord } from '$lib/shortcuts/types.js';
import { parseLayoutConfig } from '$lib/utils.js';
import { isWorkspaceIconId, type WorkspaceIconId } from './workspaceIcons.js';
import { defaultCompositorMode, isCompositorMode, type CompositorMode } from './compositorModes.js';
import type { LayoutPresetId } from './compositor/layoutPresets.js';
import type { FloatingPresetId } from './compositor/floatingPresets.js';
import { normalizeFloatingFrame, type FloatingFrameState } from './floatingWorkspace.js';
import type { ColorScheme } from '$lib/theme/types.js';
import type { SettingsPanelId } from './settings/settingsNav.js';

/** @deprecated Legacy `theme` field — migrated to `themePresetId` + `colorScheme`. */
export type DemoTheme = 'dark' | 'light' | 'studio';
export type DemoStyle = 'border' | 'soft' | 'accent' | 'thin';
export type DemoSurface = 'flush' | 'card' | 'inset';
/** Tab shape inside pane tab bars: flush tabs vs detached rounded chips (card surface). */
export type DemoTabShape = 'attached' | 'chips';
/** Workspace strip in the status row: named tabs vs compact dots (Hyprland/GNOME style). */
export type WorkspaceBarStyle = 'tabs' | 'dots';
/** Workspace dot indicator shape (dots bar mode only). */
export type WorkspaceDotShape = 'square' | 'round';
/** Clock placement in the top status bar. */
export type TopBarClockPosition = 'trailing' | 'center';
/** Tab/group motion curve slugs shared with the QML Horizon settings schema. */
export type TabMotionCurve = 'snappy' | 'outExpo' | 'easeOutCirc' | 'softEaseOut' | 'easeOutQuint' | 'easeInOutCubic' | 'quick';
/** Surface rendering material: solid opaque layers vs translucent frosted glass. */
export type SurfaceMaterial = 'solid' | 'glass';
/** Root pane (L0) backdrop source behind surfaces. */
export type BaseBackdropPreset =
	| 'theme'
	| 'aurora'
	| 'ember'
	| 'dusk'
	| 'mountain'
	| 'coastal'
	| 'custom';

export interface DemoSettings {
	themePresetId: string;
	colorScheme: ColorScheme;
	style: DemoStyle;
	surface: DemoSurface;
	/** Card mode: rounded, gapped tab chips instead of flush attached tabs. */
	tabShape: DemoTabShape;
	/** Card mode: inset pane body from tab row with inter-card gutter margins. */
	cardContentInset: boolean;
	/** Pad nested group panes so a layout-within-a-layout reads as an inset region. */
	insetHierarchy: boolean;
	/** Align surface layers with Inset Hierarchy (back layers darker → front layers lighter, exact outer = inner + gap radii, no static shadows). */
	brandInsetLayers: boolean;
	/** Surface rendering mode: solid opaque vs frosted translucent glass. */
	surfaceMaterial: SurfaceMaterial;
	/** Frosted glass backdrop blur radius (px). */
	glassBlur: number;
	/** Frosted glass backdrop saturation (%). */
	glassSaturate: number;
	/** Frosted glass backdrop contrast (%). */
	glassContrast: number;
	/** Theme-derived smoky glass scrim opacity (%) for legibility over bright wallpapers (ADR-0011). */
	glassScrim: number;
	/** Base layer (L0) backdrop preset or custom image URL. */
	baseBackdrop: BaseBackdropPreset;
	/** Custom image URL or data URI rendered on L0 when `baseBackdrop === 'custom'`. */
	baseImageUrl: string;
	/** Display name of an uploaded wallpaper file (for the picker; not rendered). */
	baseImageName: string;
	accent: string;
	pad: number;
	/** Corner radius for tabs, chips, and nested cards (px). */
	radius: number;
	inset: number;
	tabGap: number;
	tabH: number;
	toolbarH: number;
	minWidthRatio: number;
	minHeightRatio: number;
	maxDepth: number;
	disableResizeSplits: boolean;
	disableDragAndDrop: boolean;
	hideTabBar: boolean;
	keepAlive: boolean;
	tabCycleButtons: boolean;
	/** Distribute tabs evenly across the tab bar width (per pane). */
	fullWidthTabs: boolean;
	/** Stretch a single tab across the pane tab bar. */
	singleTabFullWidth: boolean;
	/** Collapse inactive tabs to an icon chip; the active tab expands with its title. */
	collapseInactiveTabs: boolean;
	dimOtherPanes: boolean;
	/** Opacity for non-hovered panes when `dimOtherPanes` is on (0–1). */
	dimHoverOpacity: number;
	/** Dim unfocused panes and gray their active-tab top edge; focused pane keeps accent. */
	highlightFocusedPane: boolean;
	/** Selected-tab top edge color on unfocused panes (hex). */
	inactivePaneTabEdge: string;
	/** How much unfocused pane surfaces stay toward the base color (lower = darker). */
	inactivePaneSurfaceMix: number;
	/** Brightness filter on unfocused panes (0–1). */
	inactivePaneBrightness: number;
	motion: Motion;
	/** Shared duration for tab geometry, window/workspace slides, and group slides (ms). */
	tabGeometryMs: number;
	/** Motion curve slug for tab FLIP/pill and workspace tabs. */
	tabCurve: TabMotionCurve;
	/** Motion curve slug for window, workspace, and group content slides. */
	slideCurve: TabMotionCurve;
	/** Hover emphasis duration (ms). */
	hoverMs: number;
	workspaceBarStyle: WorkspaceBarStyle;
	/** Dots bar: inactive desktop indicator color. */
	workspaceDotInactiveColor: string;
	workspaceDotActiveColor: string;
	workspaceDotInactiveOpacity: number;
	workspaceDotActiveOpacity: number;
	workspaceDotShape: WorkspaceDotShape;
	workspaceDotSize: number;
	workspaceDotActiveWidth: number;
	workspaceDotGap: number;
	/** Dots mode: show new/close controls only when the workspace strip is hovered or focused. */
	workspaceDotsHoverActions: boolean;
	/** Dots mode: hide the dot row until hover, focus, or a short beat after desktop changes. */
	workspaceDotsAutoHide: boolean;
	/** Where the date/time sits in the top status bar. */
	topBarClockPosition: TopBarClockPosition;
	showLeftSidebar: boolean;
	showRightSidebar: boolean;
	/** Turtle mark in the top bar leading cluster (before sidebar toggle). */
	showTopBarLogo: boolean;
	/** Width of the left shell sidebar card (px). */
	leftSidebarWidth: number;
	/** Width of the right shell sidebar card (px). */
	rightSidebarWidth: number;
}

/** Drag/lower bound for shell sidebar cards (px). */
export const SIDEBAR_MIN_WIDTH = 180;
/** Drag/upper bound for shell sidebar cards (px). */
export const SIDEBAR_MAX_WIDTH = 560;
/** Default shell sidebar width (px). */
export const SIDEBAR_DEFAULT_WIDTH = 260;

export const DEFAULT_SETTINGS: DemoSettings = {
	themePresetId: 'darkmatter',
	colorScheme: 'dark',
	style: 'accent',
	surface: 'flush',
	tabShape: 'attached',
	cardContentInset: false,
	insetHierarchy: false,
	brandInsetLayers: true,
	surfaceMaterial: 'solid',
	glassBlur: 16,
	glassSaturate: 145,
	glassContrast: 106,
	glassScrim: 40,
	baseBackdrop: 'theme',
	baseImageUrl: '',
	baseImageName: '',
	accent: '#3db8ff',
	pad: 6,
	radius: 3,
	inset: 8,
	tabGap: 4,
	tabH: 28,
	toolbarH: 28,
	minWidthRatio: 0.1,
	minHeightRatio: 0.2,
	maxDepth: 6,
	disableResizeSplits: false,
	disableDragAndDrop: false,
	hideTabBar: false,
	keepAlive: true,
	tabCycleButtons: false,
	fullWidthTabs: false,
	singleTabFullWidth: false,
	collapseInactiveTabs: false,
	dimOtherPanes: true,
	dimHoverOpacity: 0.68,
	highlightFocusedPane: true,
	inactivePaneTabEdge: '#8b949e',
	inactivePaneSurfaceMix: 58,
	inactivePaneBrightness: 0.86,
	motion: 'full',
	tabGeometryMs: 170,
	tabCurve: 'snappy',
	slideCurve: 'outExpo',
	hoverMs: 140,
	workspaceBarStyle: 'tabs',
	workspaceDotInactiveColor: '#ffffff',
	workspaceDotActiveColor: '#ffffff',
	workspaceDotInactiveOpacity: 0.45,
	workspaceDotActiveOpacity: 1,
	workspaceDotShape: 'square',
	workspaceDotSize: 7,
	workspaceDotActiveWidth: 18,
	workspaceDotGap: 4,
	workspaceDotsHoverActions: true,
	workspaceDotsAutoHide: false,
	topBarClockPosition: 'trailing',
	showLeftSidebar: false,
	showRightSidebar: false,
	showTopBarLogo: false,
	leftSidebarWidth: SIDEBAR_DEFAULT_WIDTH,
	rightSidebarWidth: SIDEBAR_DEFAULT_WIDTH
};

const SETTINGS_KEY = 'horizon-layout:fullscreen:settings:v10';
const SETTINGS_KEY_V9 = 'horizon-layout:fullscreen:settings:v9';
const SETTINGS_KEY_V8 = 'horizon-layout:fullscreen:settings:v8';
const SETTINGS_KEY_V7 = 'horizon-layout:fullscreen:settings:v7';
const SETTINGS_KEY_V6 = 'horizon-layout:fullscreen:settings:v6';
const SETTINGS_KEY_V5 = 'horizon-layout:fullscreen:settings:v5';
const SETTINGS_KEY_V4 = 'horizon-layout:fullscreen:settings:v4';
const SETTINGS_KEY_V3 = 'horizon-layout:fullscreen:settings:v3';
const SETTINGS_KEY_V2 = 'horizon-layout:fullscreen:settings:v2';
const SETTINGS_KEY_V1 = 'horizon-layout:fullscreen:settings:v1';
const CHORDS_KEY = 'horizon-layout:fullscreen:chords:v1';
const LAYOUT_KEY = 'horizon-layout:fullscreen:layout:v1';
const WORKSPACES_KEY = 'horizon-layout:fullscreen:workspaces:v1';

function readJson<T>(key: string): T | null {
	if (!browser) return null;
	try {
		const raw = localStorage.getItem(key);
		return raw ? (JSON.parse(raw) as T) : null;
	} catch {
		return null;
	}
}

function writeJson(key: string, value: unknown) {
	if (!browser) return;
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// ignore quota / private-mode failures
	}
}

function migrateLegacyTheme(saved: Partial<DemoSettings> & { theme?: DemoTheme }): DemoSettings {
	// Removed settings are stripped so stale values do not persist.
	const rest: Record<string, unknown> = { ...saved };
	delete rest['theme'];
	delete rest['workspaceBarAtBottom'];
	delete rest['showBottomDock'];
	delete rest['sidebarTogglePlacement'];
	delete rest['paneChromePlacement'];
	delete rest['splitShellChrome'];
	// A single shared `sidebarWidth` predates independent left/right widths.
	const legacySidebarWidth = rest['sidebarWidth'];
	delete rest['sidebarWidth'];
	const base = { ...DEFAULT_SETTINGS, ...rest };
	for (const [key, min, max] of [['tabGeometryMs', 0, 900], ['hoverMs', 0, 300]] as const) {
		const n = Number(base[key]);
		base[key] = Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : DEFAULT_SETTINGS[key];
	}
	const curves = ['snappy', 'outExpo', 'easeOutCirc', 'softEaseOut', 'easeOutQuint', 'easeInOutCubic', 'quick'];
	const curveAliases: Record<string, TabMotionCurve> = { tab: 'snappy', easeTab: 'snappy', layout: 'outExpo', easeLayout: 'outExpo', expo: 'outExpo' };
	const resolveCurve = (value: unknown, fallback: TabMotionCurve): TabMotionCurve => {
		const mapped = curveAliases[String(value)] ?? value;
		return curves.includes(String(mapped)) ? (mapped as TabMotionCurve) : fallback;
	};
	base.tabCurve = resolveCurve(base.tabCurve, DEFAULT_SETTINGS.tabCurve);
	base.slideCurve = resolveCurve(base.slideCurve, DEFAULT_SETTINGS.slideCurve);
	if (typeof legacySidebarWidth === 'number') {
		base.leftSidebarWidth = legacySidebarWidth;
		base.rightSidebarWidth = legacySidebarWidth;
	}
	// Surface, tab shape, and card content inset retired with the always-on card shell.
	base.surface = 'flush';
	base.tabShape = 'attached';
	base.cardContentInset = false;
	if (saved.themePresetId) return base as DemoSettings;
	const legacy = saved.theme;
	if (legacy === 'studio') {
		base.themePresetId = 'studio';
		base.colorScheme = 'dark';
	} else if (legacy === 'light') {
		base.themePresetId = 'darkmatter';
		base.colorScheme = 'light';
	} else {
		base.themePresetId = 'darkmatter';
		base.colorScheme = 'dark';
	}
	return base as DemoSettings;
}

function loadInitialSettings(): DemoSettings {
	const savedV10 = readJson<Partial<DemoSettings> & { theme?: DemoTheme }>(SETTINGS_KEY);
	if (savedV10) {
		return migrateLegacyTheme(savedV10);
	}
	const savedV9 = readJson<Partial<DemoSettings> & { theme?: DemoTheme }>(SETTINGS_KEY_V9);
	if (savedV9) {
		const migrated = migrateLegacyTheme(savedV9);
		writeJson(SETTINGS_KEY, migrated);
		return migrated;
	}
	const savedV8 = readJson<Partial<DemoSettings> & { theme?: DemoTheme }>(SETTINGS_KEY_V8);
	if (savedV8) {
		const migrated = migrateLegacyTheme({
			...savedV8,
			tabGap:
				savedV8.tabGap === 0 || savedV8.tabGap === undefined
					? DEFAULT_SETTINGS.tabGap
					: savedV8.tabGap
		});
		writeJson(SETTINGS_KEY, migrated);
		return migrated;
	}
	const savedV7 = readJson<Partial<DemoSettings> & { theme?: DemoTheme }>(SETTINGS_KEY_V7);
	if (savedV7) {
		const migrated = migrateLegacyTheme({ ...savedV7, cardContentInset: false });
		writeJson(SETTINGS_KEY, migrated);
		return migrated;
	}
	const savedV6 = readJson<Partial<DemoSettings> & { theme?: DemoTheme }>(SETTINGS_KEY_V6);
	if (savedV6) {
		const migrated = migrateLegacyTheme(savedV6);
		writeJson(SETTINGS_KEY, migrated);
		return migrated;
	}
	const savedV5 = readJson<Partial<DemoSettings> & { theme?: DemoTheme }>(SETTINGS_KEY_V5);
	if (savedV5) {
		const migrated = migrateLegacyTheme({
			...savedV5,
			tabCycleButtons: false,
			fullWidthTabs: false,
			singleTabFullWidth: false
		});
		writeJson(SETTINGS_KEY, migrated);
		return migrated;
	}
	const savedV4 = readJson<Partial<DemoSettings> & { theme?: DemoTheme }>(SETTINGS_KEY_V4);
	if (savedV4) {
		const migrated = migrateLegacyTheme(savedV4);
		writeJson(SETTINGS_KEY, migrated);
		return migrated;
	}
	const savedV3 = readJson<Partial<DemoSettings> & { theme?: DemoTheme }>(SETTINGS_KEY_V3);
	if (savedV3) {
		const migrated = migrateLegacyTheme(savedV3);
		writeJson(SETTINGS_KEY, migrated);
		return migrated;
	}
	const savedV2 = readJson<Partial<DemoSettings> & { theme?: DemoTheme }>(SETTINGS_KEY_V2);
	if (savedV2) {
		const migrated = migrateLegacyTheme(savedV2);
		writeJson(SETTINGS_KEY, migrated);
		return migrated;
	}
	const savedV1 = readJson<Partial<DemoSettings>>(SETTINGS_KEY_V1);
	if (savedV1) {
		// When migrating from v1, force tabCycleButtons to default false
		const rest: Partial<DemoSettings> = { ...savedV1 };
		delete rest.tabCycleButtons;
		return { ...DEFAULT_SETTINGS, ...rest, tabCycleButtons: false };
	}
	return { ...DEFAULT_SETTINGS };
}

/** Reactive demo settings. Mutate properties directly. */
export const settings = $state<DemoSettings>(loadInitialSettings());

/** Active settings dialog sidebar section (shared singleton — not persisted). */
export const settingsModalUi = $state({
	section: 'shortcuts' as SettingsPanelId,
	/** True while the shortcuts panel records a chord; app shortcuts are unbound meanwhile. */
	recordingChord: false
});

export function resetSettingsModalSection() {
	settingsModalUi.section = 'shortcuts';
}

export function selectSettingsModalSection(id: SettingsPanelId) {
	settingsModalUi.section = id;
}

/** Per-action chord overrides keyed by action id (`null` unbinds). */
export const chordOverrides = $state<Record<string, ShortcutChord | null>>(
	readJson<Record<string, ShortcutChord | null>>(CHORDS_KEY) ?? {}
);

export function persistSettings() {
	writeJson(SETTINGS_KEY, { ...settings });
}

export function persistChords() {
	writeJson(CHORDS_KEY, { ...chordOverrides });
}

export function resetSettings() {
	Object.assign(settings, DEFAULT_SETTINGS);
	persistSettings();
	for (const id of Object.keys(chordOverrides)) delete chordOverrides[id];
	persistChords();
}

export function loadSavedLayout(): LayoutConfig | null {
	const raw = readJson<unknown>(LAYOUT_KEY);
	if (!raw) return null;
	try {
		return parseLayoutConfig(raw);
	} catch {
		return null;
	}
}

export function persistLayout(config: LayoutConfig) {
	writeJson(LAYOUT_KEY, config);
}

export function clearSavedLayout() {
	if (!browser) return;
	try {
		localStorage.removeItem(LAYOUT_KEY);
	} catch {
		// ignore
	}
}

// ── Workspaces ──
// A workspace is a named envelope around one LayoutConfig, owned by the app
// (not the library). All workspaces mount at once; only one is visible.

/** Placeholder tab id while `projectionSetupComplete` is false (never rendered). */
export const PENDING_WORKSPACE_PLACEHOLDER_TAB: Id = 'pane:__projection_setup__';

/** Valid layout shell for pending desktops; chooser replaces this on confirm. */
export const PENDING_WORKSPACE_CONFIG: LayoutConfig = {
	root: { tabs: [PENDING_WORKSPACE_PLACEHOLDER_TAB], activeTabIndex: 0 }
};

export interface Workspace {
	id: string;
	name: string;
	/** When set, shown on the workspace tab; otherwise derived from `name`. */
	icon?: WorkspaceIconId;
	config: LayoutConfig;
	activeView?: Id;
	groupLayouts: Record<string, LayoutConfig>;
	/** How windows are arranged on this desktop (graph: `Space.mode`). */
	compositorMode?: CompositorMode;
	/** Tiling-only starting tree (`empty` | `zed-like`). */
	layoutPreset?: LayoutPresetId;
	/** Floating-only starting desktop (`empty` | `editor`). */
	floatingPreset?: FloatingPresetId;
	frameOrder?: string[];
	focusedFrameId?: string | null;
	frames?: Record<string, FloatingFrameState>;
	/** False while the compositor projection chooser is showing. */
	projectionSetupComplete?: boolean;
}

export function isWorkspaceProjectionPending(ws: Workspace): boolean {
	return ws.projectionSetupComplete === false;
}

export interface WorkspaceState {
	workspaces: Workspace[];
	activeIndex: number;
}

let wsSeq = 0;
export function newWorkspaceId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return `ws-${crypto.randomUUID().slice(0, 8)}`;
	}
	wsSeq += 1;
	return `ws-${wsSeq}-${Math.random().toString(36).slice(2, 6)}`;
}

export function makeWorkspace(
	name: string,
	config: LayoutConfig,
	icon?: WorkspaceIconId
): Workspace {
	return {
		id: newWorkspaceId(),
		name,
		icon,
		config,
		groupLayouts: {},
		compositorMode: defaultCompositorMode(),
		projectionSetupComplete: true
	};
}

export function makePendingWorkspace(name: string, icon?: WorkspaceIconId): Workspace {
	return {
		id: newWorkspaceId(),
		name,
		icon,
		config: PENDING_WORKSPACE_CONFIG,
		groupLayouts: {},
		projectionSetupComplete: false
	};
}

export function applyWorkspaceProjection(
	ws: Workspace,
	mode: CompositorMode,
	layout: { config: LayoutConfig; activeView?: Id },
	layoutPreset?: LayoutPresetId
): void {
	ws.compositorMode = mode;
	ws.layoutPreset = layoutPreset;
	ws.projectionSetupComplete = true;
	ws.config = layout.config;
	ws.activeView = layout.activeView;
}

function parseWorkspace(raw: unknown): Workspace | null {
	if (!raw || typeof raw !== 'object') return null;
	const o = raw as Record<string, unknown>;
	const id = o['id'];
	const name = o['name'];
	if (typeof id !== 'string' || typeof name !== 'string') return null;
	let config: LayoutConfig;
	try {
		config = parseLayoutConfig(o['config'] ?? {});
	} catch {
		return null;
	}
	const groupLayouts: Record<string, LayoutConfig> = {};
	const rawGroups = o['groupLayouts'];
	if (rawGroups && typeof rawGroups === 'object') {
		for (const [key, value] of Object.entries(rawGroups as Record<string, unknown>)) {
			try {
				groupLayouts[key] = parseLayoutConfig(value);
			} catch {
				// skip malformed group layout
			}
		}
	}
	const rawActive = o['activeView'];
	const rawIcon = o['icon'];
	const rawSetup = o['projectionSetupComplete'];
	const projectionSetupComplete = rawSetup === false ? false : true;
	const rawMode = o['compositorMode'];
	const compositorMode = isCompositorMode(rawMode) ? rawMode : defaultCompositorMode();
	const rawPreset = o['layoutPreset'];
	const layoutPreset = rawPreset === 'empty' || rawPreset === 'zed-like' ? rawPreset : undefined;
	const rawFloatPreset = o['floatingPreset'];
	const floatingPreset =
		rawFloatPreset === 'empty' || rawFloatPreset === 'editor' ? rawFloatPreset : undefined;
	const frameOrder = Array.isArray(o['frameOrder'])
		? (o['frameOrder'] as string[]).filter((id) => typeof id === 'string')
		: undefined;
	const focusedFrameId =
		typeof o['focusedFrameId'] === 'string'
			? o['focusedFrameId']
			: o['focusedFrameId'] === null
				? null
				: undefined;
	const frames: Record<string, FloatingFrameState> = {};
	const rawFrames = o['frames'];
	if (rawFrames && typeof rawFrames === 'object') {
		for (const [key, value] of Object.entries(rawFrames as Record<string, unknown>)) {
			if (!value || typeof value !== 'object') continue;
			const normalized = normalizeFloatingFrame(value as Record<string, unknown>, key);
			if (normalized) frames[key] = normalized;
		}
	}
	return {
		id,
		name,
		icon: isWorkspaceIconId(rawIcon) ? rawIcon : undefined,
		config,
		activeView: typeof rawActive === 'string' ? rawActive : undefined,
		groupLayouts,
		compositorMode: projectionSetupComplete ? compositorMode : undefined,
		layoutPreset,
		floatingPreset,
		frameOrder,
		focusedFrameId,
		frames: Object.keys(frames).length > 0 ? frames : undefined,
		projectionSetupComplete
	};
}

function parseWorkspaceState(raw: unknown): WorkspaceState | null {
	if (!raw || typeof raw !== 'object') return null;
	const o = raw as Record<string, unknown>;
	if (!Array.isArray(o['workspaces'])) return null;
	const workspaces = o['workspaces']
		.map(parseWorkspace)
		.filter((ws): ws is Workspace => ws !== null);
	if (workspaces.length === 0) return null;
	const idx = typeof o['activeIndex'] === 'number' ? Math.trunc(o['activeIndex']) : 0;
	return {
		workspaces,
		activeIndex: Math.min(Math.max(idx, 0), workspaces.length - 1)
	};
}

/** The seeded IDE-style layout — one workspace among many, not the whole app. */
export const DEMO_WORKSPACE_NAME = 'Demo';

/** Load persisted workspaces, migrating a legacy single layout if present. */
export function loadWorkspaceState(fallback: LayoutConfig): WorkspaceState {
	const parsed = parseWorkspaceState(readJson<unknown>(WORKSPACES_KEY));
	if (parsed) return parsed;
	const config = loadSavedLayout() ?? fallback;
	return {
		workspaces: [makeWorkspace(DEMO_WORKSPACE_NAME, config)],
		activeIndex: 0
	};
}

export function persistWorkspaceState(state: WorkspaceState) {
	writeJson(WORKSPACES_KEY, {
		activeIndex: state.activeIndex,
		workspaces: state.workspaces.map((ws) => ({
			id: ws.id,
			name: ws.name,
			icon: ws.icon,
			config: ws.config,
			activeView: ws.activeView,
			groupLayouts: ws.groupLayouts,
			compositorMode: ws.compositorMode,
			layoutPreset: ws.layoutPreset,
			floatingPreset: ws.floatingPreset,
			frameOrder: ws.frameOrder,
			focusedFrameId: ws.focusedFrameId,
			frames: ws.frames
				? Object.fromEntries(
						Object.entries(ws.frames).map(([id, f]) => [
							id,
							{
								id: f.id,
								rect: f.rect,
								z: f.z,
								layout: f.layout,
								activeView: f.activeView,
								hostMaximized: f.hostMaximized
							}
						])
					)
				: undefined,
			projectionSetupComplete: ws.projectionSetupComplete
		}))
	});
}

export function clearSavedWorkspaces() {
	if (!browser) return;
	try {
		localStorage.removeItem(WORKSPACES_KEY);
	} catch {
		// ignore
	}
}

// ── Persistent Pin Overlay UI state (ADR-0011) ──
export interface PinOverlayUiState {
	tabs: Id[];
	activeTab: Id | null;
	open: boolean;
	chassis: 'modal' | 'dock';
	dockWidth: number;
}

const PIN_OVERLAY_KEY = 'horizon-layout:fullscreen:pin-overlay:v1';

export const DEFAULT_PIN_OVERLAY: PinOverlayUiState = {
	tabs: [],
	activeTab: null,
	open: false,
	chassis: 'modal',
	dockWidth: 380
};

export function loadPinOverlay(): PinOverlayUiState {
	const raw = readJson<Partial<PinOverlayUiState>>(PIN_OVERLAY_KEY);
	if (!raw) return { ...DEFAULT_PIN_OVERLAY, tabs: [] };
	const tabs = Array.isArray(raw.tabs)
		? raw.tabs.filter((t): t is Id => typeof t === 'string' && t.length > 0)
		: [];
	const activeTab =
		typeof raw.activeTab === 'string' && tabs.includes(raw.activeTab as Id)
			? (raw.activeTab as Id)
			: (tabs[0] ?? null);
	const dockWidth =
		typeof raw.dockWidth === 'number' && Number.isFinite(raw.dockWidth)
			? Math.min(Math.max(Math.round(raw.dockWidth), 260), 720)
			: DEFAULT_PIN_OVERLAY.dockWidth;
	return {
		tabs,
		activeTab,
		open: Boolean(raw.open) && tabs.length > 0,
		chassis: raw.chassis === 'dock' ? 'dock' : 'modal',
		dockWidth
	};
}

export function persistPinOverlay(state: PinOverlayUiState) {
	writeJson(PIN_OVERLAY_KEY, {
		tabs: [...state.tabs],
		activeTab: state.activeTab,
		open: state.open,
		chassis: state.chassis,
		dockWidth: state.dockWidth
	});
}
