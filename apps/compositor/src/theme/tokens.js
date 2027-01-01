// Horizon stage visual tokens — resolved from the flat-layout mockup
// (docs/artifacts/flat-layout-motion_mockup.html :root + horizon-contract/qml-mapping.md §3).
//
// Solid-mode dark palette: back:darker -> front:lighter across the L0–L3 ladder.
// QML cannot evaluate CSS color-mix(); every value here is precomputed sRGB.
// Alpha borders use the Tailwind slash form (`border-[#5e5854]/40`), which
// svelte-qml lowers to Qt's #AARRGGBB.

export const HL = {
	// Base swatches (mockup :root)
	panel: '#242120',
	frame: '#5e5854',
	fg: '#ece7e2',
	muted: '#9a918a',
	accent: '#5ab6f8',
	toneSuccess: '#56c271',
	toneWarning: '#e0ad48',
	toneDanger: '#f06a62',
	textInverted: '#0c0c0c',

	// Solid surface ladder (ADR-0008): L0 < L1 < L2 < L3-muted < L3 < tab-active
	layer0: '#0a0909', // panel 28% + black
	layer1: '#161414', // panel 62% + black
	layer2: '#242120', // panel
	layer3muted: '#2e2b2a', // panel 95% + fg 5%
	layer3: '#363331', // panel 91% + fg 9%
	layer3hover: '#3c3937', // panel 88% + fg 12%
	tabActiveBg: '#464341', // panel 83% + fg 17%
	toolbarBg: '#171514', // midpoint of L0 body and L2 pane card
	wellDim: '#302d2b', // L3 * brightness(0.88) for unfocused wells

	// Popover / menu plate (mockup: layer-2 96% + black)
	popover: '#1f1d1c',

	// Glass base (panel 66% + black, then 96.5% + fg 3.5%). Alpha tokens are
	// applied per layer by the glass pass; kept here so the stage has one source.
	glassBase: '#201d1c',
	glassScrim: '#000000'
};

// Default wallpaper used by the L0 bed and by every frosted overlay/menu plate.
// QML resolves it against the app bundle; the browser uses the served example path.
export const WALLPAPER_SRC =
	typeof Qt !== 'undefined' && typeof Qt.resolvedUrl === 'function'
		? Qt.resolvedUrl('../../apps/compositor/assets/solid-black.png')
		: '/apps/compositor/assets/solid-black.png';

// Turtle mark shown in the bottom-left corner of the status bar.
export const TURTLE_MARK_SRC =
	typeof Qt !== 'undefined' && typeof Qt.resolvedUrl === 'function'
		? Qt.resolvedUrl('../../apps/compositor/assets/turtle-mark.svg')
		: '/apps/compositor/assets/turtle-mark.svg';

// Qt hex colour is #AARRGGBB (unlike CSS #RRGGBBAA).
export function alphaQml(hex, pct) {
	const a = Math.max(0, Math.min(255, Math.round((pct / 100) * 255)))
		.toString(16)
		.padStart(2, '0');
	return `#${a}${hex.slice(1)}`;
}

/**
 * Resolved glass tokens at the default scrim (0%). Chromium's computed styles for
 * the mockup at glass/0% scrim: clear fg tint over the blurred Mountain Dusk backdrop,
 * borders switch from frame-alpha to fg-alpha, and panes get the lit rim.
 */
export const HL_GLASS = {
	layer1: alphaQml(HL.fg, 3.5),
	layer2: alphaQml(HL.fg, 5.5),
	layer3: alphaQml(HL.fg, 7),
	layer3Dim: alphaQml(HL.fg, 6), // unfocused well ~ brightness(0.88) of 7%
	layer3muted: alphaQml(HL.fg, 4.5),
	layer3hover: alphaQml(HL.fg, 10),
	tabActiveBg: alphaQml(HL.fg, 14),
	toolbarBg: alphaQml(HL.fg, 2.75), // half of glass L2, between body and pane
	borderLayer1: alphaQml(HL.fg, 14),
	borderLayer2: alphaQml(HL.fg, 13),
	borderSubtle: alphaQml(HL.fg, 11),
	borderHover: alphaQml(HL.fg, 24),
	// Lit rim ring / top highlight (mockup --hl-rim-lit / --hl-rim-lit-focus).
	rim: alphaQml(HL.fg, 20),
	rimFocused: alphaQml(HL.fg, 28),
	rimTop: alphaQml(HL.fg, 22),
	rimTopFocused: alphaQml(HL.fg, 30),
	// Solid-mode lit rim (fg 16/24 ring, fg 18/26 highlight).
	solidRim: alphaQml(HL.fg, 16),
	solidRimFocused: alphaQml(HL.fg, 24),
	solidRimTop: alphaQml(HL.fg, 18),
	solidRimTopFocused: alphaQml(HL.fg, 26),
	// Menu/popover plate over glass (layer2 96% + black from the mockup).
	popover: '#1f1d1c'
};

// Nested Group child panes step one notch lighter than their parent L2 card (mockup CSS):
// solid = panel 94/87/79% + fg 6/13/21%; glass at scrim 0 = fg 8.5 / 10.5 / 18% alpha.
export const HL_NESTED = {
	solid: {
		layer2: '#302d2c',
		layer3: '#3e3b39',
		layer3Dim: '#373432',
		tabActiveBg: '#4e4b49'
	},
	glass: {
		layer2: alphaQml(HL.fg, 8.5),
		layer3: alphaQml(HL.fg, 10.5),
		layer3Dim: alphaQml(HL.fg, 9.2),
		tabActiveBg: alphaQml(HL.fg, 18)
	}
};

// Named alpha helpers as they appear in the mockup CSS.
export const HL_BORDER = {
	subtle: 'border-[#5e5854]/35',
	layer1: 'border-[#5e5854]/45',
	layer2: 'border-[#5e5854]/40',
	hover: 'border-[#5e5854]/65',
	focused: 'border-[#5e5854]/75'
};

export const BRAND_TOKENS = {
	surface0: HL.layer0,
	surface1: HL.layer1,
	surface2: HL.layer2,
	surface3: HL.layer3,
	surfaceActive: HL.tabActiveBg,
	border: '#4a4542',
	borderStrong: '#5e5854',
	textStrong: HL.fg,
	text: '#b8b0a9',
	textMuted: HL.muted,
	textInverted: '#0c0c0c',
	accent: HL.accent,
	brand: HL.toneSuccess,
	danger: HL.toneDanger
};

export const HORIZON_THEME = {
	system: false,
	scheme: 'dark',
	colors: {
		background: HL.layer0,
		foreground: HL.fg,
		card: HL.layer2,
		'card-foreground': HL.fg,
		popover: HL.popover,
		'popover-foreground': HL.fg,
		muted: HL.layer3,
		'muted-foreground': HL.muted,
		secondary: HL.layer3,
		'secondary-foreground': HL.fg,
		accent: HL.layer3hover,
		'accent-foreground': HL.fg,
		border: '#4a4542',
		input: '#5e5854',
		ring: HL.accent,
		destructive: HL.toneDanger,
		'destructive-foreground': HL.fg,
		primary: HL.fg,
		'primary-foreground': HL.textInverted
	}
};

// Layout contract numbers shared with horizon-contract LAYOUT_TOKENS.
export const HORIZON_METRICS = {
	pad: 6,
	gap: 6,
	outerPadding: 6,
	panePadding: 6,
	borderWidth: 1,
	tabBarHeight: 24,
	toolbarHeight: 28,
	headerGap: 6,
	tabGap: 4,
	tabHeight: 24,
	tabMaxWidth: 168,
	radius: 4,
	radiusLayer2: 10,
	radiusLayer1: 16,
	minPaneW: 180,
	minPaneH: 120,
	groupMinW: 140,
	groupMinH: 96,
	resizerHitSize: 12
};

// Semantic motion tokens (TRL-27): curve slugs + durations shared with the
// settings Motion section and the scroll/group motion helpers.
export const MOTION = {
	tabGeometryMs: 170,
	hoverMs: 140,
	tabCurve: 'snappy',
	slideCurve: 'outExpo',
	curves: {
		snappy: [0.2, 0, 0, 1],
		outExpo: [0.16, 1, 0.3, 1],
		softEaseOut: [0.25, 1, 0.5, 1],
		easeOutQuint: [0.23, 1, 0.32, 1],
		easeInOutCubic: [0.65, 0.05, 0.36, 1],
		quick: [0.15, 0, 0.1, 1]
	}
};
