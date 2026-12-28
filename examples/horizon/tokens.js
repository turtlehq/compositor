// Single source of truth for Horizon stage colors (Turtle brand system dark tokens).
// Source: ~/turtle/company/brand/system/tokens.css

export const BRAND_TOKENS = {
	surface0: '#060606', // --surface-0 (Root Pane L0)
	surface1: '#111111', // --surface-1 (Workspace shell L1)
	surface2: '#191919', // --surface-2 (Pane card L2)
	surface3: '#222222', // --surface-3 (Content well L3)
	surfaceActive: '#2b2b2b', // --surface-active
	border: '#2e2e2e', // --grey-5
	borderStrong: '#4b4b4b', // --grey-6
	textStrong: '#fafafa', // --grey-11
	text: '#aeaeae', // --grey-9
	textMuted: '#8f8f8f', // --grey-8
	textInverted: '#0c0c0c', // --text-inverted (dark)
	accent: '#4f8bff', // --link-dark
	brand: '#63a77e', // --brand-green
	danger: '#e5534b' // --status-outage (dark equivalent)
};

export const HORIZON_THEME = {
	system: false,
	scheme: 'dark',
	colors: {
		background: BRAND_TOKENS.surface0,
		foreground: BRAND_TOKENS.textStrong,
		card: BRAND_TOKENS.surface2,
		'card-foreground': BRAND_TOKENS.textStrong,
		popover: BRAND_TOKENS.surface2,
		'popover-foreground': BRAND_TOKENS.textStrong,
		muted: BRAND_TOKENS.surface3,
		'muted-foreground': BRAND_TOKENS.textMuted,
		secondary: BRAND_TOKENS.surface3,
		'secondary-foreground': BRAND_TOKENS.textStrong,
		accent: BRAND_TOKENS.surfaceActive,
		'accent-foreground': BRAND_TOKENS.textStrong,
		border: BRAND_TOKENS.border,
		input: BRAND_TOKENS.borderStrong,
		ring: BRAND_TOKENS.accent,
		destructive: BRAND_TOKENS.danger,
		'destructive-foreground': BRAND_TOKENS.textStrong,
		primary: BRAND_TOKENS.textStrong,
		'primary-foreground': BRAND_TOKENS.textInverted
	}
};

export const HORIZON_METRICS = {
	gap: 6,
	outerPadding: 6,
	panePadding: 6,
	borderWidth: 1,
	tabBarHeight: 34,
	headerGap: 6,
	minPaneW: 160,
	minPaneH: 110,
	resizerHitSize: 12
};

