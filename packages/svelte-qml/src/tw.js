// Tailwind-shaped utility classes for Qt Quick items.
//
// Parses a space-separated class string into QML property assignments,
// flexbox/grid layout styles, MultiEffect shadows/blur/filters, and property
// transitions. Tracks previous values so removed classes cleanly reset, and
// lazily attaches HoverHandler / TapHandler / viewport resize listeners when
// variant prefixes (hover:, active:, sm:, md:, lg:) are present.
import { bodyOf, hasGlass, setGlass } from './glass.js';
import {
	getDevicePixelRatio,
	getViewportWidth,
	onDevicePixelRatioChange,
	onViewportResize,
	scheduleLayout
} from './layout.js';
import { getVirtualClock, monoFamily } from './qt.js';
import { getThemeToken, registerVarSubscriber, resolveVar, unregisterVarSubscriber } from './css-vars.js';
import { COLOR_NAMES } from './theme/colors.js';
import { onMotionChange, prefersReducedMotion } from './theme/motion.js';
import { getTheme, onThemeChange, setTheme } from './theme/theme.js';
import { enableSelection } from './selection.js';
import { onSafeAreaChange, parseSafeClass, safeSpace } from './safe-area.js';
import { parseArbitraryNumber, parseSpacing } from './spacing.js';
import { getOverlay } from './overlay.js';
import { BLUR_SIGMA, MULTI_EFFECT_SHADOW, blurForCssSigma } from './fx-tokens.js';

export { blurForCssSigma } from './fx-tokens.js';
import { configureScrollView, createScrollView } from './scroll-view.js';

export { bindFlickableWheel, configureScrollView, createScrollView } from './scroll-view.js';

export function getColorScheme() {
	return getTheme().scheme;
}

export function setColorScheme(mode) {
	setTheme({ scheme: mode === 'light' ? 'light' : 'dark' });
}

function onSchemeChange(fn) {
	let last = getColorScheme();
	return onThemeChange(({ scheme }) => {
		if (scheme === last) return;
		last = scheme;
		fn();
	});
}

// The theme colors the classes being applied have used so far, as `--color-*`.
let themeKeys = new Set();

const PALETTE = {
	white: '#ffffff',
	black: '#000000',
	transparent: 'transparent',
	slate: {
		50: '#f8fafc', 100: '#f1f5f9', 200: '#e2e8f0', 300: '#cbd5e1', 400: '#94a3b8',
		500: '#64748b', 600: '#475569', 700: '#334155', 800: '#1e293b', 900: '#0f172a', 950: '#020617'
	},
	gray: {
		50: '#f9fafb', 100: '#f3f4f6', 200: '#e5e7eb', 300: '#d1d5db', 400: '#9ca3af',
		500: '#6b7280', 600: '#4b5563', 700: '#374151', 800: '#1f2937', 900: '#111827', 950: '#030712'
	},
	zinc: {
		50: '#fafafa', 100: '#f4f4f5', 200: '#e4e4e7', 300: '#d4d4d8', 400: '#a1a1aa',
		500: '#71717a', 600: '#52525b', 700: '#3f3f46', 800: '#27272a', 900: '#18181b', 950: '#09090b'
	},
	neutral: {
		50: '#fafafa', 100: '#f5f5f5', 200: '#e5e5e5', 300: '#d4d4d4', 400: '#a3a3a3',
		500: '#737373', 600: '#525252', 700: '#404040', 800: '#262626', 900: '#171717', 950: '#0a0a0a'
	},
	stone: {
		50: '#fafaf9', 100: '#f5f5f4', 200: '#e7e5e4', 300: '#d6d3d1', 400: '#a8a29e',
		500: '#78716c', 600: '#57534e', 700: '#44403c', 800: '#292524', 900: '#1c1917', 950: '#0c0a09'
	},
	red: {
		50: '#fef2f2', 100: '#fee2e2', 200: '#fecaca', 300: '#fca5a5', 400: '#f87171',
		500: '#ef4444', 600: '#dc2626', 700: '#b91c1c', 800: '#991b1b', 900: '#7f1d1d', 950: '#450a0a'
	},
	orange: {
		50: '#fff7ed', 100: '#ffedd5', 200: '#fed7aa', 300: '#fdba74', 400: '#fb923c',
		500: '#f97316', 600: '#ea580c', 700: '#c2410c', 800: '#9a3412', 900: '#7c2d12', 950: '#431407'
	},
	amber: {
		50: '#fffbeb', 100: '#fef3c7', 200: '#fde68a', 300: '#fcd34d', 400: '#fbbf24',
		500: '#f59e0b', 600: '#d97706', 700: '#b45309', 800: '#92400e', 900: '#78350f', 950: '#451a03'
	},
	yellow: {
		50: '#fefce8', 100: '#fef9c3', 200: '#fef08a', 300: '#fde047', 400: '#facc15',
		500: '#eab308', 600: '#ca8a04', 700: '#a16207', 800: '#854d0e', 900: '#713f12', 950: '#422006'
	},
	lime: {
		50: '#f7fee7', 100: '#ecfccb', 200: '#d9f99d', 300: '#bef264', 400: '#a3e635',
		500: '#84cc16', 600: '#65a30d', 700: '#4d7c0f', 800: '#3f6212', 900: '#365314', 950: '#1a2e05'
	},
	green: {
		50: '#f0fdf4', 100: '#dcfce7', 200: '#bbf7d0', 300: '#86efac', 400: '#4ade80',
		500: '#22c55e', 600: '#16a34a', 700: '#15803d', 800: '#166534', 900: '#14532d', 950: '#052e16'
	},
	emerald: {
		50: '#ecfdf5', 100: '#d1fae5', 200: '#a7f3d0', 300: '#6ee7b7', 400: '#34d399',
		500: '#10b981', 600: '#059669', 700: '#047857', 800: '#065f46', 900: '#064e3b', 950: '#022c22'
	},
	teal: {
		50: '#f0fdfa', 100: '#ccfbf1', 200: '#99f6e4', 300: '#5eead4', 400: '#2dd4bf',
		500: '#14b8a6', 600: '#0d9488', 700: '#0f766e', 800: '#115e59', 900: '#134e4a', 950: '#042f2e'
	},
	cyan: {
		50: '#ecfeff', 100: '#cffafe', 200: '#a5f3fc', 300: '#67e8f9', 400: '#22d3ee',
		500: '#06b6d4', 600: '#0891b2', 700: '#0e7490', 800: '#155e75', 900: '#164e63', 950: '#083344'
	},
	sky: {
		50: '#f0f9ff', 100: '#e0f2fe', 200: '#bae6fd', 300: '#7dd3fc', 400: '#38bdf8',
		500: '#0ea5e9', 600: '#0284c7', 700: '#0369a1', 800: '#075985', 900: '#0c4a6e', 950: '#082f49'
	},
	blue: {
		50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 300: '#93c5fd', 400: '#60a5fa',
		500: '#3b82f6', 600: '#2563eb', 700: '#1d4ed8', 800: '#1e40af', 900: '#1e3a8a', 950: '#172554'
	},
	indigo: {
		50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 300: '#a5b4fc', 400: '#818cf8',
		500: '#6366f1', 600: '#4f46e5', 700: '#4338ca', 800: '#3730a3', 900: '#312e81', 950: '#1e1b4b'
	},
	violet: {
		50: '#f5f3ff', 100: '#ede9fe', 200: '#ddd6fe', 300: '#c4b5fd', 400: '#a78bfa',
		500: '#8b5cf6', 600: '#7c3aed', 700: '#6d28d9', 800: '#5b21b6', 900: '#4c1d95', 950: '#2e1065'
	},
	purple: {
		50: '#faf5ff', 100: '#f3e8ff', 200: '#e9d5ff', 300: '#d8b4fe', 400: '#c084fc',
		500: '#a855f7', 600: '#9333ea', 700: '#7e22ce', 800: '#6b21a8', 900: '#581c87', 950: '#3b0764'
	},
	fuchsia: {
		50: '#fdf4ff', 100: '#fae8ff', 200: '#f5d0fe', 300: '#f0abfc', 400: '#e879f9',
		500: '#d946ef', 600: '#c026d3', 700: '#a21caf', 800: '#86198f', 900: '#701a75', 950: '#4a044e'
	},
	pink: {
		50: '#fdf2f8', 100: '#fce7f3', 200: '#fbcfe8', 300: '#f9a8d4', 400: '#f472b6',
		500: '#ec4899', 600: '#db2777', 700: '#be185d', 800: '#9d174d', 900: '#831843', 950: '#500724'
	},
	rose: {
		50: '#fff1f2', 100: '#ffe4e6', 200: '#fecdd3', 300: '#fda4af', 400: '#fb7185',
		500: '#f43f5e', 600: '#e11d48', 700: '#be123c', 800: '#9f1239', 900: '#881337', 950: '#4c0519'
	}
};

const TEXT_SIZES = {
	xs: 12,
	sm: 14,
	base: 16,
	lg: 18,
	xl: 20,
	'2xl': 24,
	'3xl': 30,
	'4xl': 36,
	'5xl': 48,
	'6xl': 60,
	'7xl': 72,
	'8xl': 96,
	'9xl': 128
};

const RADII = {
	none: 0,
	sm: 2,
	'': 4,
	md: 6,
	lg: 8,
	xl: 12,
	'2xl': 16,
	'3xl': 24,
	full: 9999
};

// Tailwind default max-width scale (rem × 16).
const MAX_WIDTHS = {
	xs: 320,
	sm: 384,
	md: 448,
	lg: 512,
	xl: 576,
	'2xl': 672,
	'3xl': 768,
	'4xl': 896,
	'5xl': 1024,
	'6xl': 1152,
	'7xl': 1280,
};

const FONT_WEIGHTS = {
	thin: 100,
	extralight: 200,
	light: 300,
	normal: 400,
	medium: 500,
	semibold: 600,
	bold: 700,
	extrabold: 800,
	black: 900
};

const FONT_FAMILIES = {
	sans: 'sans-serif',
	serif: 'serif',
	mono: 'monospace'
};

const TRACKING = {
	tighter: -0.8,
	tight: -0.4,
	normal: 0,
	wide: 0.4,
	wider: 0.8,
	widest: 1.6
};

// Qt.AlignLeft = 1, Qt.AlignRight = 2, Qt.AlignHCenter = 4, Qt.AlignJustify = 8
const TEXT_ALIGN = {
	left: 1,
	right: 2,
	center: 4,
	justify: 8
};

// Qt.AlignTop = 32, Qt.AlignBottom = 64, Qt.AlignVCenter = 128
const VERTICAL_ALIGN = {
	top: 32,
	bottom: 64,
	middle: 128
};

// Font.MixedCase = 0, AllUppercase = 1, AllLowercase = 2, Capitalize = 4
const TEXT_TRANSFORM = {
	'normal-case': 0,
	uppercase: 1,
	lowercase: 2,
	capitalize: 4
};

// Tailwind pairs each text size with a line height in px. Any other size gets
// the inherited 1.5.
const TEXT_LINES = { xs: 16, sm: 20, base: 24, lg: 28, xl: 28, '2xl': 32, '3xl': 36, '4xl': 40 };

const LEADING = {
	none: 1.0,
	tight: 1.25,
	snug: 1.375,
	normal: 1.5,
	relaxed: 1.625,
	loose: 2.0
};

// Image.Stretch = 0, PreserveAspectFit = 1, PreserveAspectCrop = 2, Pad = 6
const OBJECT_FIT = {
	fill: 0,
	contain: 1,
	cover: 2,
	'scale-down': 1,
	none: 6
};

// Image horizontalAlignment (1=Left, 2=Right, 4=HCenter) & verticalAlignment (32=Top, 64=Bottom, 128=VCenter)
const OBJECT_POS = {
	center: [4, 128],
	top: [4, 32],
	bottom: [4, 64],
	left: [1, 128],
	right: [2, 128],
	'left-top': [1, 32],
	'right-top': [2, 32],
	'left-bottom': [1, 64],
	'right-bottom': [2, 64]
};

const TEXT_SHADOWS = {
	none: null,
	sm: '#66000000',
	'': '#99000000',
	md: '#aa000000',
	lg: '#cc000000'
};

// Item.TransformOrigin: TopLeft..BottomRight = 0..8
const TRANSFORM_ORIGIN = {
	'top-left': 0,
	top: 1,
	'top-right': 2,
	left: 3,
	center: 4,
	right: 5,
	'bottom-left': 6,
	bottom: 7,
	'bottom-right': 8
};

// QEasingCurve::Type: Linear = 0, InCubic = 5, OutCubic = 6, InOutCubic = 7
const EASINGS = {
	linear: 0,
	in: 5,
	out: 6,
	'in-out': 7
};

// Qt.CursorShape
const CURSORS = {
	default: 0,
	crosshair: 2,
	wait: 3,
	text: 4,
	move: 9,
	none: 10,
	pointer: 13,
	'not-allowed': 14,
	help: 16,
	grab: 17,
	grabbing: 18
};

function parseFraction(raw) {
	const pct = /^\[(\d+(?:\.\d+)?)%\]$/.exec(raw);
	if (pct) return { pct: Number(pct[1]) / 100 };
	const m = /^(\d+)\/(\d+)$/.exec(raw);
	if (!m) return null;
	const num = Number(m[1]);
	const den = Number(m[2]);
	if (den <= 0) return null;
	return { pct: num / den };
}

function withAlpha(hex, alphaPct) {
	if (!hex.startsWith('#') || hex.length !== 7) return hex;
	const a = Math.round((Math.max(0, Math.min(100, alphaPct)) * 255) / 100)
		.toString(16)
		.padStart(2, '0');
	return `#${a}${hex.slice(1)}`;
}

function parseColor(raw) {
	const [base, alpha] = raw.split('/');
	let hex = null;

	const varRef = /^\[var\((--[a-zA-Z0-9_-]+)\)\]$/.exec(base);
	if (varRef) {
		themeKeys.add(varRef[1]);
		const value = getThemeToken(varRef[1]);
		if (typeof value === 'string') hex = value;
	}
	const arb = !hex && /^\[(#[0-9a-fA-F]{3,8}|[a-zA-Z]+)\]$/.exec(base);
	if (arb) {
		hex = arb[1];
	} else if (!hex && typeof PALETTE[base] === 'string') {
		hex = PALETTE[base];
	} else if (!hex && COLOR_NAMES.includes(base)) {
		const key = `--color-${base}`;
		themeKeys.add(key);
		hex = getThemeToken(key);
	} else if (!hex) {
		const dash = base.lastIndexOf('-');
		if (dash > 0) {
			const group = PALETTE[base.slice(0, dash)];
			const shade = base.slice(dash + 1);
			if (group && typeof group === 'object' && group[shade]) {
				hex = group[shade];
			}
		}
	}

	if (!hex) return null;
	if (alpha !== undefined && /^\d+$/.test(alpha)) {
		return withAlpha(hex, Number(alpha));
	}
	return hex;
}

const JUSTIFY = {
	start: 'flex-start',
	center: 'center',
	end: 'flex-end',
	between: 'space-between',
	around: 'space-around',
	evenly: 'space-evenly'
};

const ALIGN = {
	auto: 'auto',
	start: 'flex-start',
	center: 'center',
	end: 'flex-end',
	stretch: 'stretch'
};

const ALIGN_CONTENT = {
	start: 'flex-start',
	center: 'center',
	end: 'flex-end',
	between: 'space-between',
	stretch: 'stretch'
};

const SHADOWS = MULTI_EFFECT_SHADOW;

const BREAKPOINTS = {
	sm: 640,
	md: 768,
	lg: 1024,
	xl: 1280,
	'2xl': 1536
};

const COLOR_TRANS_PROPS = new Set(['color', 'border.color']);
const TRANS_PROP_SETS = {
	transition: ['color', 'border.color', 'opacity', 'scale', 'rotation', 'translate.x', 'translate.y', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'],
	'transition-colors': ['color', 'border.color'],
	'transition-transform': ['scale', 'rotation', 'translate.x', 'translate.y'],
	'transition-opacity': ['opacity'],
	'transition-all': ['color', 'border.color', 'opacity', 'scale', 'rotation', 'translate.x', 'translate.y', 'radius', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft']
};

function parseToken(token, elementName, out, layout, fx, trans, extra) {
	const safe = parseSafeClass(token);
	if (safe) {
		for (const side of safe.sides) {
			const n = safeSpace(safe, side);
			const Side = side[0].toUpperCase() + side.slice(1);
			layout[safe.kind ? safe.kind + Side : side] = n;
			if (safe.kind === 'padding') out[`${side}Padding`] = n;
		}
		return;
	}
	if (token === 'glass' || token === 'above-glass') {
		extra.glass = token === 'glass' ? 'glass' : 'above';
		return;
	}
	const select = /^select-(text|all|none|auto)$/.exec(token);
	if (select) {
		layout.select = select[1];
		if (select[1] === 'text' || select[1] === 'all') enableSelection();
		return;
	}
	let neg = false;
	if (token.startsWith('-')) {
		neg = true;
		token = token.slice(1);
	}

	// Flexbox, Grid & positioning bare tokens
	if (token === 'flex') { layout.display = 'flex'; return; }
	if (token === 'inline-flex') { layout.display = 'flex'; layout.inline = true; return; }
	if (token === 'grid') { layout.display = 'grid'; return; }
	if (token === 'flex-row') { layout.flexDirection = 'row'; return; }
	if (token === 'flex-col') { layout.flexDirection = 'column'; return; }
	if (token === 'flex-row-reverse') { layout.flexDirection = 'row-reverse'; return; }
	if (token === 'flex-col-reverse') { layout.flexDirection = 'column-reverse'; return; }
	if (token === 'flex-wrap') { layout.flexWrap = 'wrap'; return; }
	if (token === 'flex-nowrap') { layout.flexWrap = 'nowrap'; return; }
	if (token === 'flex-1') { layout.flexGrow = 1; layout.flexShrink = 1; layout.flexBasis = 0; return; }
	if (token === 'flex-auto') { layout.flexGrow = 1; layout.flexShrink = 1; layout.flexBasis = null; return; }
	if (token === 'flex-none') { layout.flexGrow = 0; layout.flexShrink = 0; layout.flexBasis = null; return; }
	if (token === 'grow') { layout.flexGrow = 1; return; }
	if (token === 'grow-0') { layout.flexGrow = 0; return; }
	if (token === 'shrink') { layout.flexShrink = 1; return; }
	if (token === 'shrink-0') { layout.flexShrink = 0; return; }
	if (token === 'absolute') { layout.position = 'absolute'; return; }
	if (token === 'relative') { layout.position = 'relative'; return; }
	if (token === 'z-0') { out.z = 0; return; }
	if (token === 'z-auto') { out.z = 0; return; }
	if (token.startsWith('z-')) {
		const rest = token.slice(2);
		if (/^\d+$/.test(rest)) {
			out.z = Number(rest);
			return;
		}
		const n = parseArbitraryNumber(rest);
		if (n !== null) out.z = n;
		return;
	}

	// Order
	if (token === 'order-first') { layout.order = -9999; return; }
	if (token === 'order-last') { layout.order = 9999; return; }
	if (token === 'order-none') { layout.order = 0; return; }
	if (token.startsWith('order-')) {
		const rest = token.slice(6);
		const n = /^\d+$/.test(rest) ? Number(rest) : parseArbitraryNumber(rest);
		if (n !== null) layout.order = (neg ? -1 : 1) * n;
		return;
	}

	// Aspect ratio
	if (token === 'aspect-square') { layout.aspectRatio = 1; return; }
	if (token === 'aspect-video') { layout.aspectRatio = 16 / 9; return; }
	if (token.startsWith('aspect-[')) {
		const m = /^aspect-\[(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\]$/.exec(token);
		if (m && Number(m[2]) > 0) layout.aspectRatio = Number(m[1]) / Number(m[2]);
		return;
	}

	// Grid columns, rows & spans
	if (token.startsWith('grid-cols-')) {
		const n = Number(token.slice(10));
		if (Number.isInteger(n) && n >= 1 && n <= 12) layout.gridCols = n;
		return;
	}
	if (token.startsWith('grid-rows-')) {
		const n = Number(token.slice(10));
		if (Number.isInteger(n) && n >= 1 && n <= 12) layout.gridRows = n;
		return;
	}
	if (token === 'col-span-full') { layout.colSpan = 'full'; return; }
	if (token.startsWith('col-span-')) {
		const n = Number(token.slice(9));
		if (Number.isInteger(n) && n >= 1 && n <= 12) layout.colSpan = n;
		return;
	}
	if (token === 'row-span-full') { layout.rowSpan = 'full'; return; }
	if (token.startsWith('row-span-')) {
		const n = Number(token.slice(9));
		if (Number.isInteger(n) && n >= 1 && n <= 12) layout.rowSpan = n;
		return;
	}

	// Transitions, easing & delay
	if (token in TRANS_PROP_SETS) {
		for (const p of TRANS_PROP_SETS[token]) trans.props.add(p);
		return;
	}
	if (token.startsWith('duration-')) {
		const n = Number(token.slice(9));
		if (Number.isFinite(n) && n >= 0) trans.duration = n;
		return;
	}
	if (token.startsWith('delay-')) {
		const n = Number(token.slice(6));
		if (Number.isFinite(n) && n >= 0) trans.delay = n;
		return;
	}
	if (token.startsWith('ease-')) {
		const key = token.slice(5);
		if (key in EASINGS) trans.easing = EASINGS[key];
		return;
	}

	// Keyframed animations
	if (token === 'animate-spin' || token === 'animate-pulse' || token === 'animate-bounce' || token === 'animate-none') {
		extra.animate = token.slice(8);
		return;
	}

	// Linear gradients (bg-gradient-to-*, bg-linear-to-*, from-*, via-*, to-*)
	if (token.startsWith('bg-gradient-to-') || token.startsWith('bg-linear-to-')) {
		const dir = token.startsWith('bg-gradient-to-') ? token.slice(15) : token.slice(13);
		if (/^(r|l|t|b|tr|tl|br|bl)$/.test(dir)) {
			if (!extra.gradient) extra.gradient = {};
			extra.gradient.dir = dir;
		}
		return;
	}
	if (token.startsWith('from-')) {
		const c = parseColor(token.slice(5));
		if (c !== null) {
			if (!extra.gradient) extra.gradient = {};
			extra.gradient.from = c;
		}
		return;
	}
	if (token.startsWith('via-')) {
		const c = parseColor(token.slice(4));
		if (c !== null) {
			if (!extra.gradient) extra.gradient = {};
			extra.gradient.via = c;
		}
		return;
	}
	if (token.startsWith('to-')) {
		const c = parseColor(token.slice(3));
		if (c !== null) {
			if (!extra.gradient) extra.gradient = {};
			extra.gradient.to = c;
		}
		return;
	}

	// Group marker (enables group-hover:, group-active:, group-focus: on descendants)
	if (token === 'group') { extra.isGroup = true; return; }

	// Outlines (outline, outline-none, outline-N, outline-offset-N, outline-<color>)
	if (token === 'outline') {
		if (!extra.outline) extra.outline = {};
		extra.outline.width = 1;
		return;
	}
	if (token === 'outline-none') {
		if (!extra.outline) extra.outline = {};
		extra.outline.width = 0;
		return;
	}
	if (token.startsWith('outline-offset-')) {
		const rest = token.slice(15);
		const n = /^\d+$/.test(rest) ? Number(rest) : parseArbitraryNumber(rest);
		if (n !== null) {
			if (!extra.outline) extra.outline = {};
			extra.outline.offset = n;
		}
		return;
	}
	if (token.startsWith('outline-')) {
		const rest = token.slice(8);
		const n = /^\d+$/.test(rest) ? Number(rest) : parseArbitraryNumber(rest);
		if (n !== null) {
			if (!extra.outline) extra.outline = {};
			extra.outline.width = n;
			return;
		}
		const c = parseColor(rest);
		if (c !== null) {
			if (!extra.outline) extra.outline = {};
			extra.outline.color = c;
		}
		return;
	}

	// Text shadows & drop-shadow & sepia
	if (token === 'text-shadow') {
		out.style = 2; // Text.Raised
		out.styleColor = TEXT_SHADOWS[''];
		return;
	}
	if (token.startsWith('text-shadow-')) {
		const key = token.slice(12);
		if (key in TEXT_SHADOWS) {
			if (!TEXT_SHADOWS[key]) {
				out.style = 0;
			} else {
				out.style = 2;
				out.styleColor = TEXT_SHADOWS[key];
			}
		}
		return;
	}
	if (token === 'drop-shadow') {
		Object.assign(fx, SHADOWS['']);
		return;
	}
	if (token.startsWith('drop-shadow-')) {
		const key = token.slice(12);
		if (key in SHADOWS) {
			if (key === 'none') {
				delete fx.shadowEnabled;
				delete fx.shadowBlur;
				delete fx.shadowVerticalOffset;
				delete fx.shadowOpacity;
				delete fx.shadowColor;
			} else {
				Object.assign(fx, SHADOWS[key]);
			}
		}
		return;
	}
	if (token === 'sepia') {
		fx.colorization = 0.65;
		fx.colorizationColor = '#704214';
		return;
	}
	if (token === 'sepia-0') {
		delete fx.colorization;
		delete fx.colorizationColor;
		return;
	}

	// Backdrop blur (ShaderEffectSource + MultiEffect against previous sibling)
	if (token === 'backdrop-blur') {
		extra.backdropBlur = blurForCssSigma(BLUR_SIGMA['']);
		extra.usesBlur = true;
		return;
	}
	if (token.startsWith('backdrop-blur-')) {
		const key = token.slice(14);
		const sigma = key in BLUR_SIGMA ? BLUR_SIGMA[key] : parseArbitraryNumber(key);
		if (sigma !== null) {
			extra.backdropBlur = blurForCssSigma(sigma);
			if (sigma > 0) extra.usesBlur = true;
		}
		return;
	}
	if (token.startsWith('backdrop-saturate-')) {
		const n = Number(token.slice(18));
		if (Number.isFinite(n)) extra.backdropSaturate = Math.max(-1, Math.min(1, (n - 100) / 100));
		return;
	}
	if (token.startsWith('backdrop-contrast-')) {
		const n = Number(token.slice(18));
		if (Number.isFinite(n)) extra.backdropContrast = Math.max(-1, Math.min(1, (n - 100) / 100));
		return;
	}

	// Directional alpha gradient masks (mask-t/b/l/r-from-N%, mask-t/b/l/r-from-[Npx], mask-none)
	if (token === 'mask-none') {
		extra.mask = null;
		return;
	}
	if (token.startsWith('mask-')) {
		const mPct = /^mask-([tblr])-from-(\d+(?:\.\d+)?)%?$/.exec(token);
		if (mPct) {
			extra.mask = { ...(extra.mask || {}), [mPct[1]]: { pct: Math.max(0, Math.min(1, Number(mPct[2]) / 100)) } };
			return;
		}
		const mPx = /^mask-([tblr])-from-\[(\d+(?:\.\d+)?)px\]$/.exec(token);
		if (mPx) {
			extra.mask = { ...(extra.mask || {}), [mPx[1]]: { px: Math.max(1, Number(mPx[2])) } };
		}
		return;
	}

	// 3D rotations (rotate-x-*, rotate-y-*)
	if (token.startsWith('rotate-x-')) {
		const rest = token.slice(9);
		const n = /^\d+(?:\.\d+)?$/.test(rest) ? Number(rest) : parseArbitraryNumber(rest);
		if (n !== null) extra.rotateX = (neg ? -1 : 1) * n;
		return;
	}
	if (token.startsWith('rotate-y-')) {
		const rest = token.slice(9);
		const n = /^\d+(?:\.\d+)?$/.test(rest) ? Number(rest) : parseArbitraryNumber(rest);
		if (n !== null) extra.rotateY = (neg ? -1 : 1) * n;
		return;
	}

	// Skew transforms (Matrix4x4)
	if (token.startsWith('skew-x-')) {
		const rest = token.slice(7);
		const n = /^\d+(?:\.\d+)?$/.test(rest) ? Number(rest) : parseArbitraryNumber(rest);
		if (n !== null) extra.skewX = (neg ? -1 : 1) * n;
		return;
	}
	if (token.startsWith('skew-y-')) {
		const rest = token.slice(7);
		const n = /^\d+(?:\.\d+)?$/.test(rest) ? Number(rest) : parseArbitraryNumber(rest);
		if (n !== null) extra.skewY = (neg ? -1 : 1) * n;
		return;
	}

	// Space-between helpers & logical sizing aliases (inline-*, block-*, min/max-inline/block-*)
	if (token.startsWith('space-x-')) {
		const n = parseSpacing(token.slice(8), neg);
		if (n !== null) { layout.columnGap = n; out.spacing = n; }
		return;
	}
	if (token.startsWith('space-y-')) {
		const n = parseSpacing(token.slice(8), neg);
		if (n !== null) { layout.rowGap = n; out.spacing = n; }
		return;
	}
	if (token.startsWith('min-inline-')) {
		const rest = token.slice(11);
		if (rest === 'full') { layout.minWidth = 'full'; return; }
		const n = parseSpacing(rest, neg);
		if (n !== null) layout.minWidth = n;
		return;
	}
	if (token.startsWith('max-inline-')) {
		const rest = token.slice(11);
		if (rest === 'full') { layout.maxWidth = 'full'; return; }
		const n = parseSpacing(rest, neg);
		if (n !== null) layout.maxWidth = n;
		return;
	}
	if (token.startsWith('min-block-')) {
		const rest = token.slice(10);
		if (rest === 'full') { layout.minHeight = 'full'; return; }
		const n = parseSpacing(rest, neg);
		if (n !== null) layout.minHeight = n;
		return;
	}
	if (token.startsWith('max-block-')) {
		const rest = token.slice(10);
		if (rest === 'full') { layout.maxHeight = 'full'; return; }
		const n = parseSpacing(rest, neg);
		if (n !== null) layout.maxHeight = n;
		return;
	}

	// Rings (ring, ring-N, ring-offset-N, ring-<color>)
	if (token === 'ring') {
		if (!extra.ring) extra.ring = {};
		extra.ring.width = 3;
		return;
	}
	if (token.startsWith('ring-offset-')) {
		const rest = token.slice(12);
		const n = /^\d+$/.test(rest) ? Number(rest) : parseArbitraryNumber(rest);
		if (n !== null) {
			if (!extra.ring) extra.ring = {};
			extra.ring.offset = n;
		}
		return;
	}
	if (token.startsWith('ring-')) {
		const rest = token.slice(5);
		const n = /^\d+$/.test(rest) ? Number(rest) : parseArbitraryNumber(rest);
		if (n !== null) {
			if (!extra.ring) extra.ring = {};
			extra.ring.width = n;
			return;
		}
		const c = parseColor(rest);
		if (c !== null) {
			if (!extra.ring) extra.ring = {};
			extra.ring.color = c;
		}
		return;
	}

	// Shadows, blur & filters (QtQuick.Effects.MultiEffect)
	if (token === 'shadow') {
		Object.assign(fx, SHADOWS['']);
		return;
	}
	if (token.startsWith('shadow-')) {
		const key = token.slice(7);
		if (key in SHADOWS) {
			if (key === 'none') {
				delete fx.shadowEnabled;
				delete fx.shadowBlur;
				delete fx.shadowVerticalOffset;
				delete fx.shadowOpacity;
				delete fx.shadowColor;
			} else {
				Object.assign(fx, SHADOWS[key]);
			}
		}
		return;
	}
	if (token === 'blur') {
		delete fx.blurMultiplier;
		const cfg = blurForCssSigma(BLUR_SIGMA['']);
		if (cfg) { fx.blurEnabled = true; Object.assign(fx, cfg); }
		extra.usesBlur = true;
		return;
	}
	if (token.startsWith('blur-')) {
		const key = token.slice(5);
		const sigma = key in BLUR_SIGMA ? BLUR_SIGMA[key] : parseArbitraryNumber(key);
		if (sigma !== null) {
			delete fx.blurMultiplier;
			const cfg = blurForCssSigma(sigma);
			if (!cfg) {
				delete fx.blurEnabled;
				delete fx.blur;
				delete fx.blurMax;
			} else {
				fx.blurEnabled = true;
				Object.assign(fx, cfg);
				extra.usesBlur = true;
			}
		}
		return;
	}
	if (token === 'grayscale') {
		fx.saturation = -1;
		return;
	}
	if (token === 'grayscale-0') {
		delete fx.saturation;
		return;
	}
	if (token.startsWith('brightness-')) {
		const n = Number(token.slice(11));
		if (Number.isFinite(n)) fx.brightness = Math.max(-1, Math.min(1, (n - 100) / 100));
		return;
	}
	if (token.startsWith('contrast-')) {
		const n = Number(token.slice(9));
		if (Number.isFinite(n)) fx.contrast = Math.max(-1, Math.min(1, (n - 100) / 100));
		return;
	}
	if (token.startsWith('saturate-')) {
		const n = Number(token.slice(9));
		if (Number.isFinite(n)) fx.saturation = Math.max(-1, Math.min(1, (n - 100) / 100));
		return;
	}

	// Layout / anchor shorthands & absolute offsets
	if (token === 'inset-0') {
		out['anchors.fill'] = 'parent';
		layout.top = 0; layout.right = 0; layout.bottom = 0; layout.left = 0;
		return;
	}
	if (token.startsWith('inset-x-')) {
		const n = parseSpacing(token.slice(8), neg);
		if (n !== null) { layout.left = n; layout.right = n; }
		return;
	}
	if (token.startsWith('inset-y-')) {
		const n = parseSpacing(token.slice(8), neg);
		if (n !== null) { layout.top = n; layout.bottom = n; }
		return;
	}
	if (token.startsWith('inset-')) {
		const n = parseSpacing(token.slice(6), neg);
		if (n !== null) {
			out['anchors.fill'] = 'parent';
			out['anchors.margins'] = n;
			layout.top = n; layout.right = n; layout.bottom = n; layout.left = n;
			return;
		}
	}
	if (token === 'center-in-parent' || token === 'center') {
		out['anchors.centerIn'] = 'parent';
		return;
	}
	if (token === 'center-x') {
		out['anchors.horizontalCenter'] = 'parent';
		return;
	}
	if (token === 'center-y') {
		out['anchors.verticalCenter'] = 'parent';
		return;
	}

	// Visibility, clipping, scrolling & pointer events
	if (token === 'visible') { out.visible = true; layout.visible = true; return; }
	if (token === 'invisible' || token === 'hidden') { out.visible = false; layout.visible = false; return; }
	if (token === 'overflow-hidden' || token === 'overflow-clip') { out.clip = true; return; }
	if (token === 'overflow-visible') { out.clip = false; return; }
	{
		// overflow-auto shows bars only while content overflows; overflow-scroll
		// always shows the track. The x-/y- forms scroll one axis.
		const m = /^overflow-(?:([xy])-)?(auto|scroll|hidden|clip|visible)$/.exec(token);
		if (m) {
			const [, axis, kind] = m;
			const axesFor = axis ? [axis] : ['x', 'y'];
			const scrolls = kind === 'auto' || kind === 'scroll';
			if (kind !== 'visible') out.clip = true;
			for (const a of axesFor) {
				layout[a === 'x' ? 'scrollX' : 'scrollY'] = scrolls;
				if (scrolls) layout[a === 'x' ? 'overflowX' : 'overflowY'] = kind;
			}
			return;
		}
	}
	if (token === 'scrollbar-none' || token === 'scrollbar-hide') { layout.scrollbars = false; return; }
	if (token === 'pointer-events-none' || token === 'pointer-events-auto') {
		out.enabled = token === 'pointer-events-auto';
		return;
	}

	// Font style, decoration, transform, overflow & wrapping
	if (token === 'italic') { out['font.italic'] = true; return; }
	if (token === 'not-italic') { out['font.italic'] = false; return; }
	if (token === 'underline') { out['font.underline'] = true; return; }
	if (token === 'overline') { out['font.overline'] = true; return; }
	if (token === 'line-through') { out['font.strikeout'] = true; return; }
	if (token === 'no-underline') { out['font.underline'] = false; out['font.overline'] = false; out['font.strikeout'] = false; return; }
	if (token in TEXT_TRANSFORM) { out['font.capitalization'] = TEXT_TRANSFORM[token]; return; }
	if (token === 'truncate') {
		out.elide = 1; // Text.ElideRight
		out.wrapMode = 0; // Text.NoWrap
		out.maximumLineCount = 1;
		return;
	}
	if (token === 'text-ellipsis') { out.elide = 1; return; }
	if (token === 'text-clip') { out.elide = 3; return; }
	if (token === 'text-nowrap' || token === 'whitespace-nowrap' || token === 'whitespace-pre') { out.wrapMode = 0; return; }
	if (token === 'text-wrap' || token === 'whitespace-normal' || token === 'break-normal') { out.wrapMode = 1; return; }
	if (token === 'break-all') { out.wrapMode = 3; return; } // Text.WrapAnywhere
	if (token === 'break-words') { out.wrapMode = 4; return; } // Text.Wrap: only a word too long for a line
	if (token === 'tabular-nums') { out['font.features'] = { tnum: 1 }; return; }
	if (token === 'normal-nums') { out['font.features'] = {}; return; }
	if (token.startsWith('line-clamp-')) {
		const rest = token.slice(11);
		if (rest === 'none') {
			out.maximumLineCount = 2147483647;
		} else if (/^\d+$/.test(rest)) {
			out.maximumLineCount = Number(rest);
			out.elide = 1;
			out.wrapMode = 4;
		}
		return;
	}

	// Border bare utility
	if (token === 'border') { out['border.width'] = 1; return; }
	if (token === 'rounded') { out.radius = RADII['']; return; }

	// Two-segment prefixes: min/max sizing, gap, translate, alignment
	if (token.startsWith('min-w-')) {
		const rest = token.slice(6);
		if (rest === 'full') { layout.minWidth = 'full'; return; }
		const n = parseSpacing(rest, neg);
		if (n !== null) layout.minWidth = n;
		return;
	}
	if (token.startsWith('max-w-')) {
		const rest = token.slice(6);
		if (rest === 'full') { layout.maxWidth = 'full'; return; }
		if (rest in MAX_WIDTHS) { layout.maxWidth = MAX_WIDTHS[rest]; return; }
		const n = parseSpacing(rest, neg);
		if (n !== null) layout.maxWidth = n;
		return;
	}
	if (token.startsWith('min-h-')) {
		const rest = token.slice(6);
		if (rest === 'full') { layout.minHeight = 'full'; return; }
		const n = parseSpacing(rest, neg);
		if (n !== null) layout.minHeight = n;
		return;
	}
	if (token.startsWith('max-h-')) {
		const rest = token.slice(6);
		if (rest === 'full') { layout.maxHeight = 'full'; return; }
		const n = parseSpacing(rest, neg);
		if (n !== null) layout.maxHeight = n;
		return;
	}
	if (token.startsWith('gap-x-')) {
		const n = parseSpacing(token.slice(6), neg);
		if (n !== null) layout.columnGap = n;
		return;
	}
	if (token.startsWith('gap-y-')) {
		const n = parseSpacing(token.slice(6), neg);
		if (n !== null) layout.rowGap = n;
		return;
	}
	if (token.startsWith('translate-x-')) {
		setTranslate(extra, 'translateX', token.slice(12), neg);
		return;
	}
	if (token.startsWith('translate-y-')) {
		setTranslate(extra, 'translateY', token.slice(12), neg);
		return;
	}
	if (token.startsWith('justify-items-')) {
		const key = token.slice(14);
		if (key in ALIGN && key !== 'auto') layout.justifyItems = ALIGN[key];
		return;
	}
	if (token.startsWith('justify-self-')) {
		const key = token.slice(13);
		if (key in ALIGN) layout.justifySelf = ALIGN[key];
		return;
	}
	if (token.startsWith('place-content-')) {
		const key = token.slice(14);
		if (key in ALIGN_CONTENT) layout.alignContent = ALIGN_CONTENT[key];
		if (key in JUSTIFY) layout.justifyContent = JUSTIFY[key];
		return;
	}
	if (token.startsWith('place-items-')) {
		const key = token.slice(12);
		if (key in ALIGN && key !== 'auto') {
			layout.alignItems = ALIGN[key];
			layout.justifyItems = ALIGN[key];
		}
		return;
	}
	if (token.startsWith('place-self-')) {
		const key = token.slice(11);
		if (key in ALIGN) {
			layout.alignSelf = ALIGN[key];
			layout.justifySelf = ALIGN[key];
		}
		return;
	}

	const dash = token.indexOf('-');
	if (dash < 0) return;
	const prefix = token.slice(0, dash);
	const rest = token.slice(dash + 1);

	switch (prefix) {
		case 'justify': {
			if (rest in JUSTIFY) layout.justifyContent = JUSTIFY[rest];
			return;
		}
		case 'items': {
			if (rest in ALIGN && rest !== 'auto') layout.alignItems = ALIGN[rest];
			return;
		}
		case 'self': {
			if (rest in ALIGN) layout.alignSelf = ALIGN[rest];
			return;
		}
		case 'content': {
			if (rest in ALIGN_CONTENT) layout.alignContent = ALIGN_CONTENT[rest];
			return;
		}
		case 'grow': {
			const n = parseArbitraryNumber(rest);
			if (n !== null) layout.flexGrow = n;
			return;
		}
		case 'shrink': {
			const n = parseArbitraryNumber(rest);
			if (n !== null) layout.flexShrink = n;
			return;
		}
		case 'basis': {
			if (rest === 'auto') { layout.flexBasis = null; return; }
			const n = parseSpacing(rest, neg);
			if (n !== null) layout.flexBasis = n;
			return;
		}
		case 'x': {
			const n = parseSpacing(rest, neg);
			if (n !== null) out.x = n;
			return;
		}
		case 'y': {
			const n = parseSpacing(rest, neg);
			if (n !== null) out.y = n;
			return;
		}
		case 'w': {
			if (rest === 'bits-anchor') {
				layout.widthVar = '--bits-anchor-width';
				themeKeys.add(layout.widthVar);
				return;
			}
			if (rest === 'full') { layout.width = 'full'; return; }
			if (rest === 'auto') { layout.width = null; return; }
			const frac = parseFraction(rest);
			if (frac) { layout.width = frac; return; }
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.width = n; layout.width = n; }
			return;
		}
		case 'h': {
			if (rest === 'full') { layout.height = 'full'; return; }
			if (rest === 'auto') { layout.height = null; return; }
			const frac = parseFraction(rest);
			if (frac) { layout.height = frac; return; }
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.height = n; layout.height = n; }
			return;
		}
		case 'top': {
			setInset(layout, 'top', rest, neg);
			return;
		}
		case 'right': {
			setInset(layout, 'right', rest, neg);
			return;
		}
		case 'bottom': {
			setInset(layout, 'bottom', rest, neg);
			return;
		}
		case 'left': {
			setInset(layout, 'left', rest, neg);
			return;
		}
		case 'size': {
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.width = n; out.height = n; layout.width = n; layout.height = n; }
			return;
		}
		case 'gap': {
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.spacing = n; layout.gap = n; }
			return;
		}
		case 'p': {
			const n = parseSpacing(rest, neg);
			if (n !== null) {
				out.padding = n;
				layout.paddingTop = n;
				layout.paddingRight = n;
				layout.paddingBottom = n;
				layout.paddingLeft = n;
			}
			return;
		}
		case 'px': {
			const n = parseSpacing(rest, neg);
			if (n !== null) {
				out.leftPadding = n;
				out.rightPadding = n;
				layout.paddingLeft = n;
				layout.paddingRight = n;
			}
			return;
		}
		case 'py': {
			const n = parseSpacing(rest, neg);
			if (n !== null) {
				out.topPadding = n;
				out.bottomPadding = n;
				layout.paddingTop = n;
				layout.paddingBottom = n;
			}
			return;
		}
		case 'pt': {
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.topPadding = n; layout.paddingTop = n; }
			return;
		}
		case 'pr': {
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.rightPadding = n; layout.paddingRight = n; }
			return;
		}
		case 'pb': {
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.bottomPadding = n; layout.paddingBottom = n; }
			return;
		}
		case 'pl': {
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.leftPadding = n; layout.paddingLeft = n; }
			return;
		}
		case 'm': {
			const n = parseSpacing(rest, neg);
			if (n !== null) {
				layout.marginTop = n;
				layout.marginRight = n;
				layout.marginBottom = n;
				layout.marginLeft = n;
			}
			return;
		}
		case 'mx': {
			const n = parseSpacing(rest, neg);
			if (n !== null) { layout.marginLeft = n; layout.marginRight = n; }
			return;
		}
		case 'my': {
			const n = parseSpacing(rest, neg);
			if (n !== null) { layout.marginTop = n; layout.marginBottom = n; }
			return;
		}
		case 'mt': {
			const n = parseSpacing(rest, neg);
			if (n !== null) layout.marginTop = n;
			return;
		}
		case 'mr': {
			const n = parseSpacing(rest, neg);
			if (n !== null) layout.marginRight = n;
			return;
		}
		case 'mb': {
			const n = parseSpacing(rest, neg);
			if (n !== null) layout.marginBottom = n;
			return;
		}
		case 'ml': {
			const n = parseSpacing(rest, neg);
			if (n !== null) layout.marginLeft = n;
			return;
		}
		case 'bg': {
			const c = parseColor(rest);
			if (c !== null) out.color = c;
			return;
		}
		case 'inline': {
			if (rest === 'full') { layout.width = 'full'; return; }
			if (rest === 'auto') { layout.width = null; return; }
			const frac = parseFraction(rest);
			if (frac) { layout.width = frac; return; }
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.width = n; layout.width = n; }
			return;
		}
		case 'block': {
			if (rest === 'full') { layout.height = 'full'; return; }
			if (rest === 'auto') { layout.height = null; return; }
			const frac = parseFraction(rest);
			if (frac) { layout.height = frac; return; }
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.height = n; layout.height = n; }
			return;
		}
		case 'rounded': {
			if (rest in RADII) { out.radius = RADII[rest]; return; }
			// Per-corner / per-side radii (Qt 6.7+ native Rectangle properties)
			const cornerMatch = /^(tl|tr|bl|br|t|b|l|r)(?:-(.+))?$/.exec(rest);
			if (cornerMatch) {
				const which = cornerMatch[1];
				const sizeKey = cornerMatch[2] ?? '';
				const val = sizeKey in RADII ? RADII[sizeKey] : parseArbitraryNumber(sizeKey);
				if (val !== null) {
					if (which === 'tl' || which === 't' || which === 'l') out.topLeftRadius = val;
					if (which === 'tr' || which === 't' || which === 'r') out.topRightRadius = val;
					if (which === 'bl' || which === 'b' || which === 'l') out.bottomLeftRadius = val;
					if (which === 'br' || which === 'b' || which === 'r') out.bottomRightRadius = val;
				}
				return;
			}
			const arb = parseArbitraryNumber(rest);
			if (arb !== null) out.radius = arb;
			return;
		}
		case 'border': {
			if (rest === 'solid' || rest === 'dashed' || rest === 'dotted') {
				extra.borderStyle = rest;
				return;
			}
			// Per-side borders: border-t, border-r, border-b, border-l, border-x, border-y (with optional -N)
			const sideMatch = /^([trblxy])(?:-(\d+|\[\d+(?:px)?\]))?$/.exec(rest);
			if (sideMatch) {
				const side = sideMatch[1];
				const w = sideMatch[2] == null
					? 1
					: (/^\d+$/.test(sideMatch[2]) ? Number(sideMatch[2]) : parseArbitraryNumber(sideMatch[2]));
				if (w !== null) {
					if (!extra.sideBorders) extra.sideBorders = {};
					if (side === 'x') { extra.sideBorders.l = w; extra.sideBorders.r = w; }
					else if (side === 'y') { extra.sideBorders.t = w; extra.sideBorders.b = w; }
					else extra.sideBorders[side] = w;
				}
				return;
			}
			const arb = parseArbitraryNumber(rest);
			if (arb !== null) { out['border.width'] = arb; return; }
			if (/^\d+$/.test(rest)) { out['border.width'] = Number(rest); return; }
			const c = parseColor(rest);
			if (c !== null) out['border.color'] = c;
			return;
		}
		case 'text': {
			if (rest in TEXT_SIZES) {
				out['font.pixelSize'] = TEXT_SIZES[rest];
				extra.textLine = TEXT_LINES[rest] ?? TEXT_SIZES[rest];
				return;
			}
			if (rest in TEXT_ALIGN) { out.horizontalAlignment = TEXT_ALIGN[rest]; return; }
			const arb = parseArbitraryNumber(rest);
			if (arb !== null) { out['font.pixelSize'] = arb; extra.textLine = arb * 1.5; return; }
			const c = parseColor(rest);
			if (c !== null) {
				if (elementName === 'text') out.color = c;
				else if (elementName === 'icon') extra.iconStrokeColor = c;
				else if (elementName === 'input' || elementName === 'textarea') extra.inputColor = c;
				else if (elementName === 'button' || elementName === 'box' || elementName === 'label' || elementName === 'view') {
					extra.contentColor = c;
				}
			}
			return;
		}
		case 'placeholder': {
			const c = parseColor(rest);
			if (c !== null && (elementName === 'input' || elementName === 'textarea')) extra.placeholderColor = c;
			return;
		}
		case 'font': {
			if (rest in FONT_WEIGHTS) {
				out['font.weight'] = FONT_WEIGHTS[rest];
				return;
			}
			if (rest in FONT_FAMILIES) {
				out['font.family'] = rest === 'mono' ? monoFamily() : FONT_FAMILIES[rest];
				return;
			}
			const arb = /^\[(.+)\]$/.exec(rest);
			if (arb) {
				out['font.family'] = arb[1].replace(/_/g, ' ').replace(/^['"]|['"]$/g, '');
				return;
			}
			return;
		}
		case 'tracking': {
			if (rest in TRACKING) out['font.letterSpacing'] = TRACKING[rest];
			return;
		}
		case 'leading': {
			if (rest in LEADING) { out.lineHeight = LEADING[rest]; return; }
			// leading-6 is 6 spacing units; leading-[20px] is px; leading-[1.4] a factor.
			const px = /^\d+(\.\d+)?$/.test(rest) ? Number(rest) * 4 : rest.endsWith('px]') ? parseArbitraryNumber(rest) : null;
			if (px !== null) { extra.leadingPx = px; return; }
			const arb = parseArbitraryNumber(rest);
			if (arb !== null) out.lineHeight = arb;
			return;
		}
		case 'align': {
			if (rest in VERTICAL_ALIGN) out.verticalAlignment = VERTICAL_ALIGN[rest];
			return;
		}
		case 'object': {
			if (rest in OBJECT_FIT) { out.fillMode = OBJECT_FIT[rest]; return; }
			if (rest in OBJECT_POS) {
				out.horizontalAlignment = OBJECT_POS[rest][0];
				out.verticalAlignment = OBJECT_POS[rest][1];
			}
			return;
		}
		case 'origin': {
			if (rest in TRANSFORM_ORIGIN) out.transformOrigin = TRANSFORM_ORIGIN[rest];
			return;
		}
		case 'cursor': {
			if (rest in CURSORS) extra.cursor = CURSORS[rest];
			return;
		}
		case 'fill': {
			if (rest === 'none') { out.fillColor = 'transparent'; return; }
			const c = parseColor(rest);
			if (c !== null) out.fillColor = c;
			return;
		}
		case 'stroke': {
			if (rest === 'none') { out.strokeColor = 'transparent'; return; }
			const arb = parseArbitraryNumber(rest);
			if (arb !== null) { out.strokeWidth = arb; return; }
			if (/^\d+(?:\.\d+)?$/.test(rest)) { out.strokeWidth = Number(rest); return; }
			const c = parseColor(rest);
			if (c !== null) out.strokeColor = c;
			return;
		}
		case 'zoom': {
			if (/^\d+$/.test(rest)) { out.scale = Number(rest) / 100; return; }
			const arb = parseArbitraryNumber(rest);
			if (arb !== null) out.scale = arb;
			return;
		}
		case 'opacity': {
			if (/^\d+$/.test(rest)) out.opacity = Number(rest) / 100;
			return;
		}
		case 'scale': {
			if (/^\d+$/.test(rest)) out.scale = Number(rest) / 100;
			return;
		}
		case 'rotate': {
			const n = /^\d+$/.test(rest) ? Number(rest) : parseArbitraryNumber(rest);
			if (n !== null) out.rotation = (neg ? -1 : 1) * n;
			return;
		}
		case 'z': {
			if (/^\d+$/.test(rest)) out.z = (neg ? -1 : 1) * Number(rest);
			return;
		}
	}
}

function flattenClass(value) {
	if (!value) return '';
	if (typeof value === 'string') return value;
	if (Array.isArray(value)) return value.map(flattenClass).filter(Boolean).join(' ');
	if (typeof value === 'object') {
		return Object.entries(value)
			.filter(([, v]) => Boolean(v))
			.map(([k]) => k)
			.join(' ');
	}
	return String(value);
}

function readProp(item, key) {
	const path = key.split('.');
	let target = item;
	for (const part of path.slice(0, -1)) {
		if (!target || !(part in target)) return { exists: false };
		target = target[part];
	}
	const leaf = path[path.length - 1];
	if (!target || !(leaf in target)) return { exists: false };
	return { exists: true, value: target[leaf] };
}

/** Qt throws if a destroyed item is touched. Teardown can race a resize. */
function qmlAlive(obj) {
	if (obj == null) return false;
	try {
		String(obj);
		return true;
	} catch {
		return false;
	}
}

function isStandaloneHoverHandler(twHover) {
	return Boolean(twHover?.hoveredChanged?.connect);
}

function destroyStandaloneHoverHandler(element) {
	const h = element.twHover;
	if (!isStandaloneHoverHandler(h)) return;
	if (typeof h.destroy === 'function') h.destroy();
	if (element.twHover === h) element.twHover = null;
}

/** Reconcile tailwind `hover:` with a lazy MouseArea (onclick / pointer events). */
export function bindElementHoverToMouseArea(element) {
	const onChange = element._twHoverOnChange;
	if (!onChange || !element.mouseArea) return;
	destroyStandaloneHoverHandler(element);
	const ma = element.mouseArea;
	if (!qmlAlive(ma)) return;
	ma.hoverEnabled = true;
	if (!element._twHoverMouseBound) {
		element._twHoverMouseBound = true;
		const sig = ma.containsMouseChanged ?? ma.hoveredChanged;
		if (sig?.connect) sig.connect(onChange);
	}
	element.twHover = {
		get hovered() {
			return Boolean(element.mouseArea?.containsMouse);
		}
	};
}

function ensureHoverHandler(element, onChange) {
	element._twHoverOnChange = onChange;
	if (element.mouseArea) {
		bindElementHoverToMouseArea(element);
		return;
	}
	if (isStandaloneHoverHandler(element.twHover)) return;
	destroyStandaloneHoverHandler(element);
	element.twHover = null;
	const handler = Qt.createQmlObject('import QtQuick\nHoverHandler {}', bodyOf(element), 'svelte-qml:hover');
	element.twHover = handler;
	handler.hoveredChanged.connect(onChange);
}

function ensurePressHandler(element, onChange) {
	element.twOnPressChange = onChange;
	// If the element already owns a MouseArea (from onclick etc.), reuse its pressedChanged.
	if (element.mouseArea || element.twTap) return;
	const handler = Qt.createQmlObject('import QtQuick\nTapHandler {}', bodyOf(element), 'svelte-qml:tap');
	element.twTap = handler;
	handler.pressedChanged.connect(onChange);
}

function ensureFocusHandler(element, onChange) {
	if (element.twFocusBound) return;
	const target = element.textInput ?? element.item;
	if (typeof target.activeFocusChanged?.connect === 'function') {
		element.twFocusBound = true;
		target.activeFocusChanged.connect(onChange);
	}
}

// The only place a Flickable is created (scroll-view.js builds it). QML rejects
// undeclared properties, so anything stored on it is declared in that QML.
function refreshHoverInSubtree(node) {
	if (node.type === 'element' && node._twHoverOnChange) {
		node._twHoverOnChange();
	}
	for (const child of node.children ?? []) refreshHoverInSubtree(child);
}

/** Re-read hover/active state for the whole tree (scroll, layout, overlays). */
export function refreshAllHovers(root) {
	if (root) refreshHoverInSubtree(root);
}

export function ensureScrollView(element) {
	if (element.scrollView) return;
	const fl = createScrollView(bodyOf(element), { fill: true });
	element.scrollView = fl;
	// A <scroll> with no class never reaches applyClasses, so set it up now.
	configureScrollView(fl, element.layout ?? {});
	// Flickable scroll moves items under the cursor without a leave event.
	const onScroll = () => refreshHoverInSubtree(element);
	if (fl.contentYChanged?.connect) fl.contentYChanged.connect(onScroll);
	if (fl.contentXChanged?.connect) fl.contentXChanged.connect(onScroll);
	// Reparent any already-attached child elements into Flickable.contentItem.
	for (const child of element.children) {
		if (child.type === 'element' && child.item) {
			child.item.parent = fl.contentItem;
		}
	}
}

function applyInputStyles(element, next, layout, extra) {
	const ti = element.textInput;
	const ph = element.placeholderItem;
	if (!ti) return;

	ti.color = extra.inputColor;
	ti.selectionColor = extra.selectionColor;
	ti.selectedTextColor = extra.selectedTextColor;
	if (ph) ph.color = extra.placeholderColor;

	const pLeft = layout.paddingLeft ?? 0;
	const pRight = layout.paddingRight ?? 0;
	const pTop = layout.paddingTop ?? 0;
	const pBottom = layout.paddingBottom ?? 0;
	ti.leftPadding = pLeft;
	ti.rightPadding = pRight;
	ti.topPadding = pTop;
	ti.bottomPadding = pBottom;
	if (ph) {
		ph.leftPadding = pLeft;
		ph.rightPadding = pRight;
		ph.topPadding = pTop;
		ph.bottomPadding = pBottom;
	}

	const fontKeys = ['font.pixelSize', 'font.family', 'font.weight', 'font.italic', 'font.letterSpacing', 'font.capitalization'];
	for (const fk of fontKeys) {
		const leaf = fk.slice(5);
		if (fk in next) {
			if (ti.font && leaf in ti.font) ti.font[leaf] = next[fk];
			if (ph?.font && leaf in ph.font) ph.font[leaf] = next[fk];
		}
	}
	if ('horizontalAlignment' in next) {
		ti.horizontalAlignment = next.horizontalAlignment;
		if (ph) ph.horizontalAlignment = next.horizontalAlignment;
	}
}

let fxWarned = false;
function isSinglePctMask(mask) {
	if (!mask) return false;
	const entries = Object.entries(mask);
	return entries.length === 1 && entries[0][1].pct != null;
}

function buildMaskSpec(mask) {
	if (!mask) return '';
	return Object.entries(mask)
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([dir, v]) => (v.px != null ? `mask:${dir}:${v.px}px` : `mask:${dir}:${v.pct}`))
		.join(',');
}

function buildMaskQml(mask) {
	if (!mask) return '';
	const [[dir, spec]] = Object.entries(mask);
	const horiz = dir === 'l' || dir === 'r';
	const reverse = dir === 't' || dir === 'l';
	const f = spec.pct;
	const stops = reverse
		? `GradientStop { position: 0.0; color: "#00ffffff" } GradientStop { position: ${1 - f}; color: "#ffffffff" }`
		: `GradientStop { position: ${f}; color: "#ffffffff" } GradientStop { position: 1.0; color: "#00ffffff" }`;
	return `maskEnabled: true; maskSource: ShaderEffectSource { hideSource: true; sourceItem: Rectangle { width: 64; height: 64; gradient: Gradient { orientation: ${horiz ? 'Gradient.Horizontal' : 'Gradient.Vertical'}; ${stops} } } }`;
}

function buildComplexMaskHelperQml(mask, qmlProps) {
	const horiz = 'l' in mask || 'r' in mask;
	const startEdge = horiz ? mask.l : mask.t;
	const endEdge = horiz ? mask.r : mask.b;
	const dimExpr = horiz ? 'Math.max(1, maskRect.width)' : 'Math.max(1, maskRect.height)';
	const hasStart = Boolean(startEdge);
	const hasEnd = Boolean(endEdge);
	const stops = [];

	if (hasStart) {
		if (startEdge.px != null) {
			const cap = hasEnd ? 0.5 : 1;
			const lenExpr = `Math.min(${startEdge.px} / ${dimExpr}, ${cap})`;
			stops.push(`GradientStop { position: 0.0; color: "#00ffffff" }`);
			stops.push(`GradientStop { position: ${lenExpr} * 0.41; color: "#24ffffff" }`);
			stops.push(`GradientStop { position: ${lenExpr} * 0.72; color: "#9effffff" }`);
			stops.push(`GradientStop { position: ${lenExpr}; color: "#ffffffff" }`);
		} else {
			const endPos = hasEnd ? Math.min(1 - startEdge.pct, 0.5) : 1 - startEdge.pct;
			stops.push(`GradientStop { position: 0.0; color: "#00ffffff" }`);
			stops.push(`GradientStop { position: ${endPos}; color: "#ffffffff" }`);
		}
	} else {
		stops.push(`GradientStop { position: 0.0; color: "#ffffffff" }`);
	}

	if (hasEnd) {
		if (endEdge.px != null) {
			const cap = hasStart ? 0.5 : 1;
			const lenExpr = `Math.min(${endEdge.px} / ${dimExpr}, ${cap})`;
			stops.push(`GradientStop { position: 1.0 - ${lenExpr}; color: "#ffffffff" }`);
			stops.push(`GradientStop { position: 1.0 - ${lenExpr} * 0.72; color: "#9effffff" }`);
			stops.push(`GradientStop { position: 1.0 - ${lenExpr} * 0.41; color: "#24ffffff" }`);
			stops.push(`GradientStop { position: 1.0; color: "#00ffffff" }`);
		} else {
			const startPos = hasStart ? Math.max(endEdge.pct, 0.5) : endEdge.pct;
			stops.push(`GradientStop { position: ${startPos}; color: "#ffffffff" }`);
			stops.push(`GradientStop { position: 1.0; color: "#00ffffff" }`);
		}
	} else {
		stops.push(`GradientStop { position: 1.0; color: "#ffffffff" }`);
	}

	const fxPart = qmlProps ? `${qmlProps}; ` : '';
	return `import QtQuick
import QtQuick.Effects
Item {
	id: helper
	anchors.fill: parent
	visible: true
	Rectangle {
		id: maskRect
		width: Math.max(1, helper.width)
		height: Math.max(1, helper.height)
		visible: false
		gradient: Gradient {
			orientation: ${horiz ? 'Gradient.Horizontal' : 'Gradient.Vertical'}
			${stops.join('\n\t\t\t')}
		}
	}
	ShaderEffectSource {
		id: maskSrc
		width: maskRect.width
		height: maskRect.height
		sourceItem: maskRect
		hideSource: true
		live: true
		visible: false
	}
	property Component effectComp: Component {
		MultiEffect {
			autoPaddingEnabled: true
			${fxPart}maskEnabled: true
			maskSource: maskSrc
			maskThresholdMin: 0.5
			maskSpreadAtMin: 1.0
		}
	}
}`;
}

function clearLayerFx(element, item) {
	// Only tear down effects tw.js created; leave layers owned by components alone.
	if (!element.twFx) return;
	const prev = element.twFx;
	item.layer.effect = null;
	item.layer.enabled = false;
	element.twFx = null;
	element.twFxSpec = '';
	if (prev) prev.destroy();
}

function isFloatingPanel(element) {
	if (element.layout?.position === 'absolute') return true;
	const { x, y } = element.attributes ?? {};
	return typeof x === 'number' && typeof y === 'number';
}

function applyEffects(element, fx, mask) {
	const item = element.item;
	if (!item.layer) return;

	// MultiEffect box shadows on absolutely positioned portal panels sample the
	// rectangle through an offscreen layer; on Qt 6 the fill often disappears
	// so only border and shadow show and content underneath bleeds through.
	if (
		isFloatingPanel(element) &&
		Object.keys(fx).length > 0 &&
		Object.keys(fx).every((k) => k.startsWith('shadow'))
	) {
		clearLayerFx(element, item);
		return;
	}

	const keys = Object.keys(fx).sort();
	const maskSpec = buildMaskSpec(mask);
	const spec = [keys.map((k) => `${k}:${JSON.stringify(fx[k])}`).join(';'), maskSpec].filter(Boolean).join('|');
	if (spec === (element.twFxSpec ?? '')) return;

	if (!spec) {
		clearLayerFx(element, item);
		return;
	}

	const qmlParts = keys.map((k) => {
		const v = fx[k];
		return `${k}: ${typeof v === 'string' ? JSON.stringify(v) : v}`;
	});
	const useComplexMask = Boolean(mask) && !isSinglePctMask(mask);
	if (mask && !useComplexMask) qmlParts.push(buildMaskQml(mask));
	const qmlProps = qmlParts.join('; ');
	try {
		const prev = element.twFx;
		if (useComplexMask) {
			const helper = Qt.createQmlObject(buildComplexMaskHelperQml(mask, qmlProps), item, 'svelte-qml:fx-mask');
			item.layer.enabled = true;
			item.layer.effect = helper.effectComp ?? helper;
			element.twFx = helper;
		} else {
			const comp = Qt.createQmlObject(
				`import QtQuick\nimport QtQuick.Effects\nComponent { MultiEffect { autoPaddingEnabled: true; ${qmlProps} } }`,
				item,
				'svelte-qml:fx'
			);
			item.layer.enabled = true;
			item.layer.effect = comp;
			element.twFx = comp;
		}
		element.twFxSpec = spec;
		if (prev) prev.destroy();
	} catch (err) {
		if (!fxWarned) {
			fxWarned = true;
			console.warn('svelte-qml: MultiEffect unavailable:', err?.message ?? err);
		}
	}
}

function applyGradient(element, grad) {
	const item = element.item;
	if (!('gradient' in item)) return;
	if (!grad?.dir || (!grad.from && !grad.to)) {
		if (element.twGrad) {
			const prev = element.twGrad;
			item.gradient = null;
			element.twGrad = null;
			element.twGradSpec = '';
			prev.destroy();
		}
		return;
	}
	const horizontal = grad.dir === 'r' || grad.dir === 'l' || grad.dir === 'tr' || grad.dir === 'br' || grad.dir === 'tl' || grad.dir === 'bl';
	const reverse = grad.dir === 'l' || grad.dir === 't' || grad.dir === 'tl' || grad.dir === 'bl';
	const cFrom = grad.from ?? 'transparent';
	const cTo = grad.to ?? 'transparent';
	const stops = reverse
		? (grad.via ? [[0, cTo], [0.5, grad.via], [1, cFrom]] : [[0, cTo], [1, cFrom]])
		: (grad.via ? [[0, cFrom], [0.5, grad.via], [1, cTo]] : [[0, cFrom], [1, cTo]]);
	const spec = `${horizontal ? 'H' : 'V'}:${stops.map(([p, c]) => `${p}=${c}`).join(',')}`;
	if (spec === (element.twGradSpec ?? '')) return;

	const stopQml = stops
		.map(([p, c]) => `GradientStop { position: ${p}; color: ${JSON.stringify(c)} }`)
		.join('\n');
	const prev = element.twGrad;
	const g = Qt.createQmlObject(
		`import QtQuick\nGradient { orientation: ${horizontal ? 'Gradient.Horizontal' : 'Gradient.Vertical'}\n${stopQml}\n}`,
		item,
		'svelte-qml:grad'
	);
	item.gradient = g;
	element.twGrad = g;
	element.twGradSpec = spec;
	if (prev) prev.destroy();
}

// A side border is a stroke, not a square bar, so it can follow the box radius.
// The path is inset by half the stroke, matching a CSS border drawn inside the box.
// Corners are quarter-circle cubics. Shape does not draw PathAngleArc, and PathArc
// can pick the other center and bulge the corner off the rounded box.
const SIDE_BORDER_K = 0.5522847498;
const SIDE_BORDER_PATH = {
	l: `
		PathMove { x: stroke.rtl > stroke.inset ? stroke.rtl : stroke.inset; y: stroke.rtl > stroke.inset ? stroke.inset : 0 }
		PathCubic { x: stroke.rtl > stroke.inset ? stroke.inset : stroke.inset; y: stroke.rtl > stroke.inset ? stroke.rtl : 0; control1X: stroke.rtl > stroke.inset ? stroke.rtl - ${SIDE_BORDER_K} * (stroke.rtl - stroke.inset) : stroke.inset; control1Y: stroke.rtl > stroke.inset ? stroke.inset : 0; control2X: stroke.inset; control2Y: stroke.rtl > stroke.inset ? stroke.rtl - ${SIDE_BORDER_K} * (stroke.rtl - stroke.inset) : 0 }
		PathLine { x: stroke.inset; y: stroke.rbl > stroke.inset ? stroke.height - stroke.rbl : stroke.height }
		PathCubic { x: stroke.rbl > stroke.inset ? stroke.rbl : stroke.inset; y: stroke.rbl > stroke.inset ? stroke.height - stroke.inset : stroke.height; control1X: stroke.inset; control1Y: stroke.rbl > stroke.inset ? stroke.height - stroke.rbl + ${SIDE_BORDER_K} * (stroke.rbl - stroke.inset) : stroke.height; control2X: stroke.rbl > stroke.inset ? stroke.rbl - ${SIDE_BORDER_K} * (stroke.rbl - stroke.inset) : stroke.inset; control2Y: stroke.rbl > stroke.inset ? stroke.height - stroke.inset : stroke.height }`,
	r: `
		PathMove { x: stroke.rtr > stroke.inset ? stroke.width - stroke.rtr : stroke.width - stroke.inset; y: stroke.rtr > stroke.inset ? stroke.inset : 0 }
		PathCubic { x: stroke.width - stroke.inset; y: stroke.rtr > stroke.inset ? stroke.rtr : 0; control1X: stroke.rtr > stroke.inset ? stroke.width - stroke.rtr + ${SIDE_BORDER_K} * (stroke.rtr - stroke.inset) : stroke.width - stroke.inset; control1Y: stroke.rtr > stroke.inset ? stroke.inset : 0; control2X: stroke.width - stroke.inset; control2Y: stroke.rtr > stroke.inset ? stroke.rtr - ${SIDE_BORDER_K} * (stroke.rtr - stroke.inset) : 0 }
		PathLine { x: stroke.width - stroke.inset; y: stroke.rbr > stroke.inset ? stroke.height - stroke.rbr : stroke.height }
		PathCubic { x: stroke.rbr > stroke.inset ? stroke.width - stroke.rbr : stroke.width - stroke.inset; y: stroke.rbr > stroke.inset ? stroke.height - stroke.inset : stroke.height; control1X: stroke.width - stroke.inset; control1Y: stroke.rbr > stroke.inset ? stroke.height - stroke.rbr + ${SIDE_BORDER_K} * (stroke.rbr - stroke.inset) : stroke.height; control2X: stroke.rbr > stroke.inset ? stroke.width - stroke.rbr + ${SIDE_BORDER_K} * (stroke.rbr - stroke.inset) : stroke.width - stroke.inset; control2Y: stroke.rbr > stroke.inset ? stroke.height - stroke.inset : stroke.height }`,
	t: `
		PathMove { x: stroke.rtl > stroke.inset ? stroke.inset : 0; y: stroke.rtl > stroke.inset ? stroke.rtl : stroke.inset }
		PathCubic { x: stroke.rtl > stroke.inset ? stroke.rtl : 0; y: stroke.inset; control1X: stroke.inset; control1Y: stroke.rtl > stroke.inset ? stroke.rtl - ${SIDE_BORDER_K} * (stroke.rtl - stroke.inset) : stroke.inset; control2X: stroke.rtl > stroke.inset ? stroke.rtl - ${SIDE_BORDER_K} * (stroke.rtl - stroke.inset) : 0; control2Y: stroke.inset }
		PathLine { x: stroke.rtr > stroke.inset ? stroke.width - stroke.rtr : stroke.width; y: stroke.inset }
		PathCubic { x: stroke.rtr > stroke.inset ? stroke.width - stroke.inset : stroke.width; y: stroke.rtr > stroke.inset ? stroke.rtr : stroke.inset; control1X: stroke.rtr > stroke.inset ? stroke.width - stroke.rtr + ${SIDE_BORDER_K} * (stroke.rtr - stroke.inset) : stroke.width; control1Y: stroke.inset; control2X: stroke.rtr > stroke.inset ? stroke.width - stroke.inset : stroke.width; control2Y: stroke.rtr > stroke.inset ? stroke.rtr - ${SIDE_BORDER_K} * (stroke.rtr - stroke.inset) : stroke.inset }`,
	b: `
		PathMove { x: stroke.rbl > stroke.inset ? stroke.inset : 0; y: stroke.rbl > stroke.inset ? stroke.height - stroke.rbl : stroke.height - stroke.inset }
		PathCubic { x: stroke.rbl > stroke.inset ? stroke.rbl : 0; y: stroke.height - stroke.inset; control1X: stroke.inset; control1Y: stroke.rbl > stroke.inset ? stroke.height - stroke.rbl + ${SIDE_BORDER_K} * (stroke.rbl - stroke.inset) : stroke.height - stroke.inset; control2X: stroke.rbl > stroke.inset ? stroke.rbl - ${SIDE_BORDER_K} * (stroke.rbl - stroke.inset) : 0; control2Y: stroke.height - stroke.inset }
		PathLine { x: stroke.rbr > stroke.inset ? stroke.width - stroke.rbr : stroke.width; y: stroke.height - stroke.inset }
		PathCubic { x: stroke.rbr > stroke.inset ? stroke.width - stroke.inset : stroke.width; y: stroke.rbr > stroke.inset ? stroke.height - stroke.rbr : stroke.height - stroke.inset; control1X: stroke.rbr > stroke.inset ? stroke.width - stroke.rbr + ${SIDE_BORDER_K} * (stroke.rbr - stroke.inset) : stroke.width; control1Y: stroke.height - stroke.inset; control2X: stroke.rbr > stroke.inset ? stroke.width - stroke.inset : stroke.width; control2Y: stroke.rbr > stroke.inset ? stroke.height - stroke.rbr + ${SIDE_BORDER_K} * (stroke.rbr - stroke.inset) : stroke.height - stroke.inset }`
};

function sideBorderQml(side) {
	return `import QtQuick
		import QtQuick.Shapes
		Shape {
			id: stroke
			anchors.fill: parent
			z: 99
			property real strokeWidth: 0
			property color strokeColor: "#27272a"
			readonly property real inset: strokeWidth / 2
			function corner(value) { return Math.min(Math.max(value, 0), width / 2, height / 2) }
			readonly property real rtl: corner(parent.topLeftRadius)
			readonly property real rtr: corner(parent.topRightRadius)
			readonly property real rbl: corner(parent.bottomLeftRadius)
			readonly property real rbr: corner(parent.bottomRightRadius)
			ShapePath {
				strokeWidth: stroke.strokeWidth
				strokeColor: stroke.strokeColor
				fillColor: "transparent"
				capStyle: ShapePath.FlatCap
				joinStyle: ShapePath.RoundJoin
				${SIDE_BORDER_PATH[side]}
			}
		}`;
}

function applySideBorders(element, sides, color) {
	if (!sides && !element.twSideBorders) return;
	if (!element.twSideBorders) element.twSideBorders = {};
	const borderColor = color ?? element.item.border?.color ?? '#27272a';
	for (const side of ['t', 'r', 'b', 'l']) {
		const w = sides?.[side] ?? 0;
		let bar = element.twSideBorders[side];
		if (w > 0) {
			if (!bar) {
				bar = Qt.createQmlObject(sideBorderQml(side), element.item, `svelte-qml:border-${side}`);
				element.twSideBorders[side] = bar;
			}
			bar.strokeWidth = w;
			bar.strokeColor = borderColor;
			bar.visible = true;
		} else if (bar) {
			bar.visible = false;
		}
	}
}

function applyRing(element, ring) {
	const w = ring?.width ?? 0;
	if (w <= 0) {
		if (element.twRing) element.twRing.visible = false;
		return;
	}
	const offset = ring?.offset ?? 0;
	const color = ring?.color ?? '#3b82f6';
	if (!element.twRing) {
		element.twRing = Qt.createQmlObject(
			'import QtQuick\nRectangle { anchors.fill: parent; color: "transparent"; z: 100 }',
			element.item,
			'svelte-qml:ring'
		);
	}
	const r = element.twRing;
	r.anchors.margins = -(w + offset);
	r.border.width = w;
	r.border.color = color;
	r.radius = (element.item.radius || 0) + w + offset;
	r.visible = true;
}

function applyKeyframeAnim(element, name) {
	const targetName = name && name !== 'none' ? name : '';
	if (targetName === (element.twKeyframeName ?? '')) return;

	if (element.twKeyframes) {
		const prevName = element.twKeyframeName;
		element.twKeyframes.stop();
		element.twKeyframes.destroy();
		element.twKeyframes = null;
		element.twKeyframeName = '';
		if (prevName === 'spin') element.item.rotation = 0;
		else if (prevName === 'pulse') element.item.opacity = 1;
		else if (prevName === 'bounce' && element.twTranslate) element.twTranslate.y = 0;
	}
	if (!targetName) return;

	let anim = null;
	if (targetName === 'spin') {
		anim = Qt.createQmlObject(
			'import QtQuick\nRotationAnimation { from: 0; to: 360; duration: 1000; loops: Animation.Infinite; running: true }',
			element.item,
			'svelte-qml:spin'
		);
		anim.target = element.item;
		anim.restart();
	} else if (targetName === 'pulse') {
		anim = Qt.createQmlObject(
			`import QtQuick
			SequentialAnimation {
				property Item animTarget
				loops: Animation.Infinite
				NumberAnimation { target: animTarget; property: "opacity"; from: 1.0; to: 0.45; duration: 900; easing.type: Easing.InOutSine }
				NumberAnimation { target: animTarget; property: "opacity"; from: 0.45; to: 1.0; duration: 900; easing.type: Easing.InOutSine }
			}`,
			element.item,
			'svelte-qml:pulse'
		);
		anim.animTarget = element.item;
		anim.restart();
	} else if (targetName === 'bounce') {
		if (!element.twTranslate) {
			element.twTranslate = Qt.createQmlObject('import QtQuick\nTranslate {}', element.item, 'svelte-qml:translate');
			syncTransforms(element);
		}
		anim = Qt.createQmlObject(
			`import QtQuick
			SequentialAnimation {
				property QtObject animTarget
				loops: Animation.Infinite
				NumberAnimation { target: animTarget; property: "y"; from: 0; to: -8; duration: 450; easing.type: Easing.OutQuad }
				NumberAnimation { target: animTarget; property: "y"; from: -8; to: 0; duration: 450; easing.type: Easing.InQuad }
			}`,
			element.item,
			'svelte-qml:bounce'
		);
		anim.animTarget = element.twTranslate;
		anim.restart();
	}

	element.twKeyframes = anim;
	element.twKeyframeName = targetName;
}

function applyOutline(element, outline) {
	const w = outline?.width ?? 0;
	if (w <= 0) {
		if (element.twOutline) element.twOutline.visible = false;
		return;
	}
	const offset = outline?.offset ?? 0;
	const color = outline?.color ?? '#3b82f6';
	if (!element.twOutline) {
		element.twOutline = Qt.createQmlObject(
			'import QtQuick\nRectangle { anchors.fill: parent; color: "transparent"; z: 101 }',
			element.item,
			'svelte-qml:outline'
		);
	}
	const o = element.twOutline;
	o.anchors.margins = -(w + offset);
	o.border.width = w;
	o.border.color = color;
	o.radius = (element.item.radius || 0) + w + offset;
	o.visible = true;
}

const fontHeights = new Map();

function fontHeight(item) {
	const { family, pixelSize, weight, italic } = item.font ?? {};
	const key = [family, pixelSize, weight, italic].join('|');
	if (!fontHeights.has(key)) {
		const metrics = Qt.createQmlObject('import QtQuick\nFontMetrics {}', item, 'svelte-qml:font-metrics');
		metrics.font = item.font;
		fontHeights.set(key, metrics.height);
		metrics.destroy?.();
	}
	return fontHeights.get(key);
}

// Give text its CSS line height. Qt puts the glyphs at the top of a taller line
// and CSS in the middle, so half the difference moves from bottom to top.
function applyLineHeight(element, extra, next) {
	if (element.name !== 'text') return;
	const item = element.item;
	const line = extra.leadingPx ?? (next.lineHeight ? next.lineHeight * item.font?.pixelSize : extra.textLine);
	const top = next.topPadding ?? 0;
	const bottom = next.bottomPadding ?? 0;
	if (!line) {
		if (!element.twLine) return;
		element.twLine = false;
		Object.assign(item, { lineHeightMode: 0, lineHeight: 1, topPadding: top, bottomPadding: bottom });
		return;
	}
	const natural = fontHeight(item);
	if (!(natural > 0)) return;
	const half = Math.round((line - natural) / 2);
	// Qt never makes the first line shorter than the font.
	const excess = Math.max(0, Math.ceil(natural) - line);
	// It also leaves the last line's extra height out in its full format (see runs.js).
	const missing = item.textFormat === 1 ? Math.max(0, Math.round(line - natural)) : 0;
	element.twLine = true;
	Object.assign(item, {
		lineHeightMode: 1, // Text.FixedHeight
		lineHeight: line,
		topPadding: top + half,
		bottomPadding: bottom - half - excess + missing
	});
}

function applyDashedBorder(element, style, width, color) {
	const isDashed = (style === 'dashed' || style === 'dotted') && width > 0;
	if (!isDashed) {
		if (element.twDashBorder) element.twDashBorder.visible = false;
		return;
	}
	// Suppress Rectangle's solid border so only the dashed ShapePath draws.
	if (element.item.border) element.item.border.width = 0;
	if (!element.twDashBorder) {
		element.twDashBorder = Qt.createQmlObject(
			`import QtQuick
			import QtQuick.Shapes
			Shape {
				id: root
				property color strokeColor: "#27272a"
				property real strokeWidth: 1
				property var dashPattern: [5, 3]
				anchors.fill: parent
				z: 98
				ShapePath {
					fillColor: "transparent"
					strokeColor: root.strokeColor
					strokeWidth: root.strokeWidth
					strokeStyle: ShapePath.DashLine
					dashPattern: root.dashPattern
					PathRectangle {
						x: root.strokeWidth / 2
						y: root.strokeWidth / 2
						width: Math.max(0, root.width - root.strokeWidth)
						height: Math.max(0, root.height - root.strokeWidth)
						radius: root.parent ? root.parent.radius : 0
					}
				}
			}`,
			element.item,
			'svelte-qml:dash-border'
		);
	}
	const db = element.twDashBorder;
	db.strokeWidth = width;
	db.strokeColor = color ?? '#27272a';
	db.dashPattern = style === 'dashed' ? [5, 3] : [1.5, 2.5];
	db.visible = true;
}

function isBackdropContentNode(node) {
	if (!node || node.type !== 'element' || !node.item) return false;
	const hasKids = Array.isArray(node.children) && node.children.some((c) => c?.type === 'element');
	if (hasKids) return true;
	const cls = node.attributes?.class || node.className || '';
	// Skip empty full-bleed click-catchers / modal scrims when resolving the backdrop behind a floating surface.
	if (cls.includes('inset-0') && !node.item.source && (!cls.includes('bg-') || /bg-(?:black|background)\/\d+/.test(cls))) {
		return false;
	}
	return true;
}

function findBackdropSourceItem(element) {
	const overlay = getOverlay();
	let cur = element;
	while (cur) {
		const siblings = cur.parent?.children;
		if (Array.isArray(siblings)) {
			const idx = siblings.indexOf(cur);
			for (let i = idx - 1; i >= 0; i--) {
				const sib = siblings[i];
				if (isBackdropContentNode(sib)) return sib.item;
			}
		}
		// Crossing a <portal> boundary: capture the live app root on `stage` (sibling of `overlay`, zero cycles).
		if (overlay && cur.item?.parent === overlay) {
			const stage = overlay.parent;
			const kids = stage?.children;
			if (kids) {
				for (let i = kids.length - 1; i >= 0; i--) {
					const k = kids[i];
					if (k && k !== overlay && k.visible !== false && (k.z ?? 0) >= 0 && k.width > 0 && k.height > 0) {
						return k;
					}
				}
			}
			return null;
		}
		cur = cur.parent;
	}
	return null;
}

function applyBackdropBlur(element, cfg, saturate = 0, contrast = 0) {
	element.twBackdropCfg = cfg ?? null;
	element.twBackdropSaturate = saturate;
	element.twBackdropContrast = contrast;
	if (!cfg) {
		if (element.twBackdrop) {
			element.twBackdrop.destroy();
			element.twBackdrop = null;
			element.twBackdropSpec = '';
		}
		return;
	}
	const srcItem = findBackdropSourceItem(element);
	if (!srcItem) return;

	const spec = `${cfg.blur}:${cfg.blurMax}:${cfg.blurMultiplier ?? 0}:${saturate}:${contrast}`;
	if (element.twBackdrop && element.twBackdropSpec === spec && element.twBackdrop.srcItem === srcItem) {
		return;
	}
	if (element.twBackdrop) {
		element.twBackdrop.destroy();
		element.twBackdrop = null;
	}
	const mult = cfg.blurMultiplier != null ? `blurMultiplier: ${cfg.blurMultiplier};` : '';
	const satProp = saturate !== 0 ? `saturation: ${saturate};` : '';
	const conProp = contrast !== 0 ? `contrast: ${contrast};` : '';
	try {
		const bd = Qt.createQmlObject(
			`import QtQuick
			import QtQuick.Effects
			Item {
				id: root
				property Item hostItem
				property Item srcItem
				property real rad: root.hostItem && root.hostItem.radius !== undefined ? root.hostItem.radius : 0
				anchors.fill: parent
				clip: true
				z: -1
				function computeSourceRect() {
					if (!root.hostItem || !root.srcItem) return Qt.rect(0, 0, 0, 0);
					var w = root.hostItem.width;
					var h = root.hostItem.height;
					if (w <= 0 || h <= 0) return Qt.rect(0, 0, 0, 0);
					if (typeof root.hostItem.mapToItem === "function") {
						var p = root.hostItem.mapToItem(root.srcItem, 0, 0);
						return Qt.rect(p.x, p.y, w, h);
					}
					return Qt.rect(root.hostItem.x - root.srcItem.x, root.hostItem.y - root.srcItem.y, w, h);
				}
				ShaderEffectSource {
					id: ses
					anchors.fill: parent
					sourceItem: root.srcItem
					sourceRect: {
						// Read position/size dependencies so QML re-evaluates on move/resize/morph.
						void (root.hostItem ? root.hostItem.x + root.hostItem.y + root.hostItem.width + root.hostItem.height : 0);
						void (root.hostItem && root.hostItem.parent ? root.hostItem.parent.x + root.hostItem.parent.y : 0);
						void (root.srcItem ? root.srcItem.x + root.srcItem.y : 0);
						return root.computeSourceRect();
					}
					live: true
					recursive: false
					smooth: true
					visible: false
				}
				Rectangle {
					id: maskRect
					width: root.width
					height: root.height
					radius: root.rad
					color: "white"
					visible: false
				}
				ShaderEffectSource {
					id: maskSrc
					width: root.width
					height: root.height
					sourceItem: maskRect
					hideSource: true
					live: true
					visible: false
				}
				MultiEffect {
					anchors.fill: parent
					source: ses
					autoPaddingEnabled: false
					blurEnabled: true
					blur: ${cfg.blur}
					blurMax: ${cfg.blurMax}
					${mult}
					${satProp}
					${conProp}
					maskEnabled: root.rad > 0
					maskSource: root.rad > 0 ? maskSrc : null
					maskThresholdMin: 0.5
					maskSpreadAtMin: 1.0
				}
			}`,
			element.item,
			'svelte-qml:backdrop'
		);
		bd.hostItem = element.item;
		bd.srcItem = srcItem;
		element.twBackdrop = bd;
		element.twBackdropSpec = spec;
	} catch (err) {
		if (!fxWarned) {
			fxWarned = true;
			console.warn('svelte-qml: backdrop-blur unavailable:', err?.message ?? err);
		}
	}
}

function syncTransforms(element) {
	const list = [];
	if (element.twTranslate) list.push(element.twTranslate);
	if (element.twSkew) list.push(element.twSkew);
	if (element.twRotX) list.push(element.twRotX);
	if (element.twRotY) list.push(element.twRotY);
	element.item.transform = list;
}

// `group-hover:`, `group-data-[state=open]:`, and `group-hover/name:` for a `group/name`.
const GROUP_VARIANT = /^group-(hover|active|focus|data-\[.+\])(?:\/([\w-]+))?$/;
const groupVariant = (variant) => (variant.startsWith('group-') ? GROUP_VARIANT.exec(variant) : null);

function findGroupAncestor(element, name = '') {
	let p = element.parent;
	while (p) {
		if (p.twGroups?.has(name)) return p;
		p = p.parent;
	}
	return null;
}

function matchesGroup([, what, name], element) {
	const group = findGroupAncestor(element, name);
	if (!group) return false;
	if (what === 'hover') return Boolean(group.twHover?.hovered);
	if (what === 'active') return Boolean(group.mouseArea?.pressed || group.twTap?.pressed);
	if (what === 'focus') return Boolean(group.textInput?.activeFocus || group.item.activeFocus);
	return matchesVariant(what, null, group);
}

function notifyGroupDescendants(group, assign) {
	const walk = (node) => {
		for (const child of node.children ?? []) {
			if (child.type !== 'element') continue;
			if (child.twHasGroup) applyClasses(child, assign);
			walk(child);
		}
	};
	walk(group);
}

// As in CSS, a `<text>` or `<icon>` takes the text color, size, weight and wrapping of what
// it sits in, unless its own classes say otherwise. Only from its parent, not from further up.
const inherits = (child) => child.type === 'element' && (child.name === 'text' || child.name === 'icon');

function inheritFromParent(element, next, extra) {
	const from = element.parent?.twContent;
	if (!from) return;
	if (element.name === 'icon') {
		extra.iconStrokeColor ??= from.color;
		return;
	}
	const own = { color: from.color, 'font.pixelSize': from.size, 'font.weight': from.weight, wrapMode: from.wrap };
	if (next['font.pixelSize'] === undefined) extra.textLine ??= from.line;
	for (const [key, value] of Object.entries(own)) if (value !== undefined) next[key] ??= value;
}

/** Note what the element's children inherit. True if that changed. */
function setContent(element, next, extra) {
	const content = { color: extra.contentColor, size: next['font.pixelSize'], line: extra.textLine, weight: next['font.weight'], wrap: next.wrapMode };
	const was = element.twContent ?? {};
	element.twContent = Object.values(content).some((value) => value !== undefined) ? content : undefined;
	return Object.keys(content).some((key) => content[key] !== was[key]);
}

/** Read the classes of the children that inherit again. */
export function updateContent(element, assign) {
	for (const child of element.children ?? []) if (inherits(child)) applyClasses(child, assign);
}

/** 1 for `full`, 0.5 for `1/2`, null for anything else. */
function parsePart(raw, neg) {
	const m = raw === 'full' ? [1, 1] : /^(\d+)\/(\d+)$/.exec(raw)?.slice(1);
	return m ? ((neg ? -1 : 1) * m[0]) / m[1] : null;
}

/** `left-1/2`, of the box around it: kept in `leftPart`. */
function setInset(layout, side, raw, neg) {
	const part = parsePart(raw, neg);
	const n = part === null ? parseSpacing(raw, neg) : null;
	if (part === null && n === null) return;
	layout[side] = n;
	layout[`${side}Part`] = part;
}

/** `translate-x-1/2`, of the element's own size: kept in `translateXPart`. */
function setTranslate(extra, name, raw, neg) {
	const part = parsePart(raw, neg);
	const n = part === null ? parseSpacing(raw, neg) : 0;
	if (n === null) return;
	extra[name] = n;
	extra[`${name}Part`] = part ?? 0;
}

/** Keep a move by part of the size right when the size changes, as it does at the first layout. */
function followSize(element, parts) {
	const moves = parts.x !== 0 || parts.y !== 0;
	if (moves && !element.twParts) {
		const again = (axis, size) => () => {
			const part = element.twParts[axis];
			if (part === 0) return;
			element.twAnims?.get(`translate.${axis}`)?.stop();
			element.twTranslate[axis] = part * element.item[size];
		};
		element.item.widthChanged?.connect(again('x', 'width'));
		element.item.heightChanged?.connect(again('y', 'height'));
	}
	if (moves || element.twParts) element.twParts = parts;
}

function moveTo(element, axis, to, trans) {
	const key = `translate.${axis}`;
	const anim = element.twAnims?.get(key);
	if (trans?.props.has(key) && (anim?.running || element.twTranslate[axis] !== to)) {
		animateProp(element, key, to, trans.duration, trans.easing, trans.delay);
	} else {
		anim?.stop();
		element.twTranslate[axis] = to;
	}
}

/** `trans` is the transition to use, or null to change at once. */
function applyExtras(element, extra, next, trans) {
	// Translate & skew transforms (combined cleanly in item.transform)
	const parts = { x: extra.translateXPart ?? 0, y: extra.translateYPart ?? 0 };
	const tx = (extra.translateX ?? 0) + parts.x * (element.item.width || 0);
	const ty = (extra.translateY ?? 0) + parts.y * (element.item.height || 0);
	let transformChanged = false;
	if (tx !== 0 || ty !== 0 || parts.x !== 0 || parts.y !== 0 || element.twTranslate) {
		if (!element.twTranslate) {
			element.twTranslate = Qt.createQmlObject('import QtQuick\nTranslate {}', element.item, 'svelte-qml:translate');
			transformChanged = true;
		}
		moveTo(element, 'x', tx, trans);
		if (extra.animate !== 'bounce') moveTo(element, 'y', ty, trans);
		followSize(element, parts);
	}

	const sx = extra.skewX ?? 0;
	const sy = extra.skewY ?? 0;
	if (sx !== 0 || sy !== 0 || element.twSkew) {
		if (!element.twSkew) {
			element.twSkew = Qt.createQmlObject('import QtQuick\nMatrix4x4 {}', element.item, 'svelte-qml:skew');
			transformChanged = true;
		}
		const tanX = Math.tan((sx * Math.PI) / 180);
		const tanY = Math.tan((sy * Math.PI) / 180);
		element.twSkew.matrix = Qt.matrix4x4(
			1, tanX, 0, 0,
			tanY, 1, 0, 0,
			0, 0, 1, 0,
			0, 0, 0, 1
		);
	}
	const rx = extra.rotateX ?? 0;
	if (rx !== 0 || element.twRotX) {
		if (!element.twRotX) {
			element.twRotX = Qt.createQmlObject(
				'import QtQuick\nRotation { property Item host; origin.x: host ? host.width / 2 : 0; origin.y: host ? host.height / 2 : 0; axis { x: 1; y: 0; z: 0 } }',
				element.item,
				'svelte-qml:rotX'
			);
			element.twRotX.host = element.item;
			transformChanged = true;
		}
		element.twRotX.angle = rx;
	}

	const ry = extra.rotateY ?? 0;
	if (ry !== 0 || element.twRotY) {
		if (!element.twRotY) {
			element.twRotY = Qt.createQmlObject(
				'import QtQuick\nRotation { property Item host; origin.x: host ? host.width / 2 : 0; origin.y: host ? host.height / 2 : 0; axis { x: 0; y: 1; z: 0 } }',
				element.item,
				'svelte-qml:rotY'
			);
			element.twRotY.host = element.item;
			transformChanged = true;
		}
		element.twRotY.angle = ry;
	}

	if (transformChanged) syncTransforms(element);

	// Cursor shape (MouseArea if present, otherwise HoverHandler), with clean reset on removal
	if (extra.cursor !== undefined) {
		element.twCursor = extra.cursor;
		if (element.mouseArea) {
			element.mouseArea.cursorShape = extra.cursor;
		} else {
			ensureHoverHandler(element, () => {});
			if ('cursorShape' in element.twHover) element.twHover.cursorShape = extra.cursor;
		}
	} else if (element.twCursor !== undefined) {
		element.twCursor = undefined;
		if (element.mouseArea) {
			element.mouseArea.cursorShape = 13; // Qt.PointingHandCursor default for clickable items
		}
		if (element.twHover && 'cursorShape' in element.twHover) {
			element.twHover.cursorShape = 0; // Qt.ArrowCursor
		}
	}

	applyLineHeight(element, extra, next);
	applyGradient(element, extra.gradient);
	applySideBorders(element, extra.sideBorders, next['border.color']);
	applyDashedBorder(element, extra.borderStyle, next['border.width'] ?? 0, next['border.color']);
	applyRing(element, extra.ring);
	applyOutline(element, extra.outline);
	applyBackdropBlur(element, extra.backdropBlur, extra.backdropSaturate ?? 0, extra.backdropContrast ?? 0);
	applyKeyframeAnim(element, extra.animate);

	// Icon stroke color from text-* utilities
	if (element.iconPath && extra.iconStrokeColor) {
		element.iconPath.strokeColor = extra.iconStrokeColor;
	}
}

function animateProp(element, key, value, duration, easing = 6, delay = 0) {
	const path = key.split('.');
	let target = element.item;
	for (const part of path.slice(0, -1)) target = part === 'translate' ? element.twTranslate : target[part];
	const prop = path[path.length - 1];

	const vc = getVirtualClock();
	if (vc && typeof vc.animate === 'function') {
		vc.animate(element, key, target, prop, value, duration, easing, delay, COLOR_TRANS_PROPS.has(key));
		return;
	}

	if (!element.twAnims) element.twAnims = new Map();
	let entry = element.twAnims.get(key);
	if (!entry) {
		const type = COLOR_TRANS_PROPS.has(key) ? 'ColorAnimation' : 'NumberAnimation';
		const seq = Qt.createQmlObject(
			`import QtQuick
			SequentialAnimation {
				property var goal
				property alias pause: p
				property alias anim: a
				PauseAnimation { id: p; duration: 0 }
				${type} { id: a; easing.type: Easing.OutCubic }
			}`,
			element.item,
			'svelte-qml:anim'
		);
		seq.anim.target = target;
		seq.anim.property = prop;
		entry = seq;
		element.twAnims.set(key, entry);
	}
	// Classes are often applied again on the way, which must not start it over.
	if (entry.running && entry.goal === value) return;
	entry.goal = value;
	entry.pause.duration = delay;
	entry.anim.easing.type = easing;
	entry.anim.duration = duration;
	entry.anim.to = value;
	entry.restart();
}

function matchesVariant(variant, state, element) {
	const attrs = element.attributes;
	const group = groupVariant(variant);
	if (group) return matchesGroup(group, element);
	if (variant === 'hover') return state.hovered;
	if (variant === 'active') return state.pressed;
	if (variant === 'focus') return state.focused;
	if (variant === 'disabled') return state.disabled;
	if (variant === 'dark') return state.dark;
	if (variant === 'motion-safe') return !state.reducedMotion;
	if (variant === 'motion-reduce') return state.reducedMotion;
	if (variant in BREAKPOINTS) return state.vpWidth >= BREAKPOINTS[variant];
	if (variant.startsWith('data-[') && variant.endsWith(']')) {
		const expr = variant.slice(6, -1);
		const eq = expr.indexOf('=');
		if (eq > 0) {
			const k = 'data-' + expr.slice(0, eq);
			const expected = expr.slice(eq + 1).replace(/^['"]|['"]$/g, '');
			return attrs != null && attrs[k] !== undefined && String(attrs[k]) === expected;
		}
		const k = 'data-' + expr;
		const val = attrs?.[k];
		return val !== undefined && val !== false && val !== null;
	}
	if (variant.startsWith('aria-[') && variant.endsWith(']')) {
		const expr = variant.slice(6, -1);
		const eq = expr.indexOf('=');
		if (eq > 0) {
			const k = 'aria-' + expr.slice(0, eq);
			const expected = expr.slice(eq + 1).replace(/^['"]|['"]$/g, '');
			return attrs != null && attrs[k] !== undefined && String(attrs[k]) === expected;
		}
		const k = 'aria-' + expr;
		const val = attrs?.[k];
		return val !== undefined && val !== false && val !== 'false' && val !== null;
	}
	return false;
}

function splitVariants(rawToken) {
	const parts = rawToken.split(':');
	if (parts.length === 1) return { variants: [], base: rawToken };
	return { variants: parts.slice(0, -1), base: parts[parts.length - 1] };
}

/** Colors for what has none in its class: a line, an icon, and what is typed. */
function parseDefaultColors(name, next, extra) {
	if (extra.glass === 'glass') {
		next.color ??= parseColor('popover');
		next['border.width'] ??= 1;
		next['border.color'] ??= parseColor('border');
	}
	if (name === 'divider') next.color ??= parseColor('border');
	else if (name === 'icon') extra.iconStrokeColor ??= parseColor('muted-foreground');
	else if (name === 'input' || name === 'textarea') {
		extra.inputColor ??= parseColor('foreground');
		extra.placeholderColor ??= parseColor('muted-foreground');
		extra.selectionColor = parseColor('primary');
		extra.selectedTextColor = parseColor('primary-foreground');
	}
}

// AppKit applies tintColor only while the window is key and drops it when the window
// is inactive. Tinting popover glass with 50% of the background made active panels much
// darker than inactive ones; the system glass separates the panel enough by itself.
// An explicit background is still mixed in as it is.
function glassLook(kind, { color = 'transparent', radius = 0, ...next }) {
	if (kind === 'above') return { color, radius, borderColor: next['border.color'] ?? 'transparent', borderWidth: next['border.width'] ?? 0 };
	return { tint: color === parseColor('popover') ? 'transparent' : color };
}

const NUMERIC_VAR_RE = /^((?:rounded(?:-[trblse]{1,2})?|gap(?:-[xy])?|p[xytrbl]?|m[xytrbl]?|w|h|min-w|min-h|max-w|max-h|top|right|bottom|left|inset(?:-[xy])?)-)\[var\((--[a-zA-Z0-9_-]+)(?:,\s*([^)]+))?\)\]$/;

/** Resolve numeric arbitrary `var(--token[, fallback])` tokens (e.g. `rounded-[var(--hl-radius-2)]` or `min-w-[var(--bits-select-anchor-width)]`). */
export function resolveNumericVarToken(base, element, keys = themeKeys) {
	const m = NUMERIC_VAR_RE.exec(base);
	if (!m) return base;
	const prefix = m[1];
	const name = m[2];
	const fallback = m[3] !== undefined ? m[3].trim() : undefined;
	if (keys) keys.add(name);
	const raw = resolveVar(element, name, fallback);
	const size = parseFloat(raw);
	if (name.startsWith('--bits-')) {
		return size > 0 ? `${prefix}[${size}px]` : null;
	}
	return Number.isFinite(size) && size >= 0 ? `${prefix}[${size}px]` : null;
}

/** Backwards-compatible wrapper used by applyClasses. */
function withSize(base, element) {
	return resolveNumericVarToken(base, element, themeKeys);
}

// Only these class outputs can change a box's measured size or flow position.
// Colors, borders' paint, transforms, opacity and effects are render-only, so
// reapplying an animated class (translate, fade) need not re-run layout.
const LAYOUT_SIGNATURE_KEYS = [
	'font.pixelSize',
	'font.family',
	'font.weight',
	'font.italic',
	'font.letterSpacing',
	'font.capitalization',
	'font.features',
	'wrapMode',
	'lineHeight',
	'elide',
	'maximumLineCount',
	'textFormat',
	'anchors.fill',
	'anchors.centerIn',
	'anchors.margins',
	'anchors.horizontalCenter',
	'anchors.verticalCenter'
];

function layoutSignature(elementName, layout, next, extra) {
	const metrics = LAYOUT_SIGNATURE_KEYS.map((key) => next[key] ?? null);
	return JSON.stringify([elementName, layout, metrics, extra.textLine ?? null, extra.leadingPx ?? null]);
}

export function applyClasses(element, assign) {
	if (!qmlAlive(element.item)) return;
	const raw = flattenClass(element.attributes.class);
	const tokens = raw ? raw.trim().split(/\s+/) : [];

	const parsed = tokens.map(splitVariants);
	const hasHover = parsed.some((p) => p.variants.includes('hover'));
	const hasActive = parsed.some((p) => p.variants.includes('active'));
	const hasFocus = parsed.some((p) => p.variants.includes('focus'));
	const hasDark = parsed.some((p) => p.variants.includes('dark'));
	const hasMotion = parsed.some((p) => p.variants.some((v) => v === 'motion-safe' || v === 'motion-reduce'));
	const hasGroup = parsed.some((p) => p.variants.some((v) => groupVariant(v) !== null));
	const hasResponsive = parsed.some((p) => p.variants.some((v) => v in BREAKPOINTS));
	const hasSafe = parsed.some((p) => parseSafeClass(p.base) !== null);
	const groups = parsed.filter((p) => p.variants.length === 0 && /^group(\/|$)/.test(p.base)).map((p) => p.base.slice(6));
	const isGroup = groups.length > 0;

	element.isGroup = isGroup;
	element.twGroups = isGroup ? new Set(groups) : null;
	element.twHasGroup = hasGroup;

	const triggerSelfAndGroup = () => {
		applyClasses(element, assign);
		if (element.isGroup) notifyGroupDescendants(element, assign);
	};

	if (hasHover || isGroup) {
		ensureHoverHandler(element, triggerSelfAndGroup);
	}
	if (hasActive || isGroup) {
		ensurePressHandler(element, triggerSelfAndGroup);
	}
	if (hasFocus || isGroup) {
		ensureFocusHandler(element, triggerSelfAndGroup);
	}
	if (hasResponsive && !element.twCleanupResize) {
		element.twCleanupResize = onViewportResize(() => applyClasses(element, assign));
	}
	if (hasSafe && !element.twCleanupSafe) {
		element.twCleanupSafe = onSafeAreaChange(() => applyClasses(element, assign));
	}
	if (hasMotion && !element.twStopMotion) {
		element.twStopMotion = onMotionChange(() => applyClasses(element, assign));
	}
	if (hasDark && !element.twStopScheme) {
		element.twStopScheme = onSchemeChange(() => applyClasses(element, assign));
	}

	const state = {
		hovered: Boolean(element.twHover?.hovered),
		pressed: Boolean(element.mouseArea?.pressed || element.twTap?.pressed),
		focused: Boolean(element.textInput?.activeFocus || element.item.activeFocus),
		disabled: Boolean(element.disabled),
		dark: getColorScheme() === 'dark',
		reducedMotion: prefersReducedMotion(),
		vpWidth: getViewportWidth()
	};

	const next = {};
	const layout = {};
	const fx = {};
	const trans = { props: new Set(), duration: 150, easing: 6, delay: 0 };
	const extra = {};

	themeKeys = new Set();
	for (const { variants, base } of parsed) {
		if (variants.length > 0 && !variants.every((v) => matchesVariant(v, state, element))) continue;
		const token = withSize(base, element);
		if (token) parseToken(token, element.name, next, layout, fx, trans, extra);
	}
	if (inherits(element)) inheritFromParent(element, next, extra);
	parseDefaultColors(element.name, next, extra);
	if (themeKeys.size > 0) registerVarSubscriber(element, themeKeys, () => applyClasses(element, assign));
	else if (element.twCleanupTheme) unregisterVarSubscriber(element);
	if (themeKeys.size > 0 || hasDark || hasMotion) {
		element.twCleanupTheme ??= () => {
			element.twStopScheme?.();
			element.twStopMotion?.();
			unregisterVarSubscriber(element);
		};
	}
	// <scroll> is always a Flickable; class parsing rebuilds layout and must not drop scroll axes.
	if (element.name === 'scroll') {
		layout.scrollX = true;
		layout.scrollY = true;
	}
	if (layout.widthVar) {
		const raw = resolveVar(element, layout.widthVar);
		const n = typeof raw === 'string' ? parseFloat(raw) : Number(raw);
		if (Number.isFinite(n) && n > 0) {
			next.width = n;
			layout.width = n;
		}
	}
	if (next['border.width'] !== undefined) layout.borderWidth = next['border.width'];
	if (extra.sideBorders) layout.sideBorders = extra.sideBorders;
	element.layout = layout;

	const onGlass = hasGlass() && extra.glass ? extra.glass : null;
	setGlass(element, onGlass, onGlass && glassLook(onGlass, next), next.enabled !== false);
	if (onGlass) {
		// The glass is the background, edge and shadow. The border keeps its room.
		next.color = 'transparent';
		next['border.width'] = 0;
		for (const key of Object.keys(fx)) if (key.startsWith('shadow')) delete fx[key];
		for (const key of ['gradient', 'sideBorders', 'borderStyle', 'backdropBlur', 'backdropSaturate', 'backdropContrast']) delete extra[key];
	}

	if (!element.twDefaults) element.twDefaults = new Map();
	if (!element.twDeferred) element.twDeferred = new Map();
	element.twDeferred.clear();

	const canAnimate = Boolean(element.twMounted) && trans.props.size > 0 && trans.duration > 0;

	// Reset properties previously set by `class` that are no longer present.
	// A copy: Qt skips the next entry when one is deleted while looping over a Map.
	for (const [key, defaultValue] of [...element.twDefaults]) {
		if (!(key in next)) {
			if (!(key in element.attributes)) {
				if (canAnimate && trans.props.has(key) && defaultValue !== 'parent') {
					animateProp(element, key, defaultValue, trans.duration, trans.easing, trans.delay);
				} else {
					assign(element, key, defaultValue);
				}
			}
			element.twDefaults.delete(key);
		}
	}

	// Apply active utility properties (explicit attributes always win).
	for (const [key, value] of Object.entries(next)) {
		if (key in element.attributes) continue;
		const current = readProp(element.item, key);
		if (!current.exists) continue;
		if (!element.twDefaults.has(key)) {
			// Qt gives a color as a live reference, which would follow the new one. And `visible`
			// is false in anything that isn't shown yet, while `enabled` inherits from a parent
			// `pointer-events-none`, so capturing those raw values would lock the element off.
			const resetValue =
				key === 'visible'
					? true
					: key === 'enabled'
						? !element.disabled
						: /color$/i.test(key)
							? String(current.value)
							: current.value;
			element.twDefaults.set(key, resetValue);
		}
		if (value === 'parent') {
			element.twDeferred.set(key, value);
			if (!element.item.parent) continue;
		}
		if (canAnimate && trans.props.has(key) && value !== 'parent' && current.value !== value) {
			animateProp(element, key, value, trans.duration, trans.easing, trans.delay);
		} else {
			assign(element, key, value);
		}
	}

	if (layout.scrollX || layout.scrollY) ensureScrollView(element);
	// Also when the classes stop scrolling: the view stays, but stops moving.
	if (element.scrollView) configureScrollView(element.scrollView, layout);
	if (element.name === 'input' || element.name === 'textarea') {
		applyInputStyles(element, next, layout, extra);
	}
	if (extra.usesBlur && !element.twCleanupDpr) {
		element.twCleanupDpr = onDevicePixelRatioChange(() => applyClasses(element, assign));
	}
	applyEffects(element, fx, extra.mask);
	applyExtras(element, extra, next, canAnimate ? trans : null);
	element.twMounted = true;
	if (!inherits(element) && setContent(element, next, extra)) updateContent(element, assign);
	const signature = layoutSignature(element.name, layout, next, extra);
	if (element.twLayoutSignature !== signature) {
		element.twLayoutSignature = signature;
		scheduleLayout(element);
	}
}

/** A `data-` attribute changed: it can matter to what is inside a `group` too. */
export function applyDataAttribute(element, assign) {
	applyClasses(element, assign);
	if (element.isGroup) notifyGroupDescendants(element, assign);
}

function refreshDescendantBackdrops(node) {
	if (!node) return;
	if (node.twBackdropCfg && !node.twBackdrop) {
		applyBackdropBlur(node, node.twBackdropCfg, node.twBackdropSaturate ?? 0, node.twBackdropContrast ?? 0);
	}
	const kids = node.children;
	if (!Array.isArray(kids)) return;
	for (let i = 0; i < kids.length; i++) {
		if (kids[i]?.type === 'element') refreshDescendantBackdrops(kids[i]);
	}
}

export function applyDeferredClasses(element, assign) {
	if (element.twDeferred) {
		for (const [key, value] of element.twDeferred) {
			if (key in element.attributes) continue;
			assign(element, key, value);
		}
	}
	if (element.twHasGroup) {
		applyClasses(element, assign);
	}
	refreshDescendantBackdrops(element);
}

