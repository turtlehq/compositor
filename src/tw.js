// Tailwind-shaped utility classes for Qt Quick items.
//
// Parses a space-separated class string into QML property assignments,
// flexbox/grid layout styles, MultiEffect shadows/blur/filters, and property
// transitions. Tracks previous values so removed classes cleanly reset, and
// lazily attaches HoverHandler / TapHandler / viewport resize listeners when
// variant prefixes (hover:, active:, sm:, md:, lg:) are present.
import { getViewportWidth, onViewportResize, scheduleLayout } from './layout.js';

const PALETTE = {
	white: '#ffffff',
	black: '#000000',
	transparent: 'transparent',
	zinc: {
		50: '#fafafa', 100: '#f4f4f5', 200: '#e4e4e7', 300: '#d4d4d8', 400: '#a1a1aa',
		500: '#71717a', 600: '#52525b', 700: '#3f3f46', 800: '#27272a', 900: '#18181b', 950: '#09090b'
	},
	slate: {
		50: '#f8fafc', 100: '#f1f5f9', 200: '#e2e8f0', 300: '#cbd5e1', 400: '#94a3b8',
		500: '#64748b', 600: '#475569', 700: '#334155', 800: '#1e293b', 900: '#0f172a', 950: '#020617'
	},
	red: {
		100: '#fee2e2', 200: '#fecaca', 300: '#fca5a5', 400: '#f87171', 500: '#ef4444',
		600: '#dc2626', 700: '#b91c1c', 800: '#991b1b', 900: '#7f1d1d'
	},
	amber: {
		100: '#fef3c7', 200: '#fde68a', 300: '#fcd34d', 400: '#fbbf24', 500: '#f59e0b',
		600: '#d97706', 700: '#b45309', 800: '#92400e', 900: '#78350f'
	},
	green: {
		100: '#dcfce7', 200: '#bbf7d0', 300: '#86efac', 400: '#4ade80', 500: '#22c55e',
		600: '#16a34a', 700: '#15803d', 800: '#166534', 900: '#14532d'
	},
	emerald: {
		100: '#d1fae5', 200: '#a7f3d0', 300: '#6ee7b7', 400: '#34d399', 500: '#10b981',
		600: '#059669', 700: '#047857', 800: '#065f46', 900: '#064e3b'
	},
	cyan: {
		100: '#cffafe', 200: '#a5f3fc', 300: '#67e8f9', 400: '#22d3ee', 500: '#06b6d4',
		600: '#0891b2', 700: '#0e7490', 800: '#155e75', 900: '#164e63'
	},
	blue: {
		100: '#dbeafe', 200: '#bfdbfe', 300: '#93c5fd', 400: '#60a5fa', 500: '#3b82f6',
		600: '#2563eb', 700: '#1d4ed8', 800: '#1e40af', 900: '#1e3a8a'
	},
	violet: {
		100: '#ede9fe', 200: '#ddd6fe', 300: '#c4b5fd', 400: '#a78bfa', 500: '#8b5cf6',
		600: '#7c3aed', 700: '#6d28d9', 800: '#5b21b6', 900: '#4c1d95'
	},
	pink: {
		100: '#fce7f3', 200: '#fbcfe8', 300: '#f9a8d4', 400: '#f472b6', 500: '#ec4899',
		600: '#db2777', 700: '#be185d', 800: '#9d174d', 900: '#831843'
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
	'5xl': 48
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

const TRACKING = {
	tighter: -0.8,
	tight: -0.4,
	normal: 0,
	wide: 0.4,
	wider: 0.8,
	widest: 1.6
};

// Qt.AlignLeft = 1, Qt.AlignRight = 2, Qt.AlignHCenter = 4
const TEXT_ALIGN = {
	left: 1,
	right: 2,
	center: 4
};

function parseArbitraryNumber(raw) {
	const m = /^\[(-?\d+(?:\.\d+)?)(?:px)?\]$/.exec(raw);
	return m ? Number(m[1]) : null;
}

function parseSpacing(raw, neg = false) {
	const sign = neg ? -1 : 1;
	if (raw === 'px') return sign * 1;
	const arb = parseArbitraryNumber(raw);
	if (arb !== null) return sign * arb;
	if (/^\d+(?:\.\d+)?$/.test(raw)) return sign * Number(raw) * 4;
	return null;
}

function withAlpha(hex, alphaPct) {
	if (!hex.startsWith('#') || hex.length !== 7) return hex;
	const a = Math.round(Math.max(0, Math.min(100, alphaPct)) * 2.55)
		.toString(16)
		.padStart(2, '0');
	return `#${a}${hex.slice(1)}`;
}

function parseColor(raw) {
	const [base, alpha] = raw.split('/');
	let hex = null;

	const arb = /^\[(#[0-9a-fA-F]{3,8}|[a-zA-Z]+)\]$/.exec(base);
	if (arb) {
		hex = arb[1];
	} else if (typeof PALETTE[base] === 'string') {
		hex = PALETTE[base];
	} else {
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

const SHADOWS = {
	none: { shadowEnabled: false },
	sm: { shadowEnabled: true, shadowBlur: 0.25, shadowVerticalOffset: 1, shadowOpacity: 0.25, shadowColor: '#000000' },
	'': { shadowEnabled: true, shadowBlur: 0.4, shadowVerticalOffset: 2, shadowOpacity: 0.35, shadowColor: '#000000' },
	md: { shadowEnabled: true, shadowBlur: 0.55, shadowVerticalOffset: 4, shadowOpacity: 0.4, shadowColor: '#000000' },
	lg: { shadowEnabled: true, shadowBlur: 0.75, shadowVerticalOffset: 8, shadowOpacity: 0.45, shadowColor: '#000000' },
	xl: { shadowEnabled: true, shadowBlur: 1.0, shadowVerticalOffset: 12, shadowOpacity: 0.5, shadowColor: '#000000' }
};

const BLURS = {
	none: 0,
	sm: 0.25,
	'': 0.4,
	md: 0.6,
	lg: 0.85
};

const BREAKPOINTS = {
	sm: 640,
	md: 768,
	lg: 1024
};

const COLOR_TRANS_PROPS = new Set(['color', 'border.color']);
const TRANS_PROP_SETS = {
	transition: ['color', 'border.color', 'opacity', 'scale', 'rotation'],
	'transition-colors': ['color', 'border.color'],
	'transition-transform': ['scale', 'rotation'],
	'transition-opacity': ['opacity'],
	'transition-all': ['color', 'border.color', 'opacity', 'scale', 'rotation', 'radius']
};

function parseToken(token, elementName, out, layout, fx, trans) {
	let neg = false;
	if (token.startsWith('-')) {
		neg = true;
		token = token.slice(1);
	}

	// Flexbox, Grid & positioning bare tokens
	if (token === 'flex') { layout.display = 'flex'; return; }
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

	// Aspect ratio
	if (token === 'aspect-square') { layout.aspectRatio = 1; return; }
	if (token === 'aspect-video') { layout.aspectRatio = 16 / 9; return; }
	if (token.startsWith('aspect-[')) {
		const m = /^aspect-\[(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\]$/.exec(token);
		if (m && Number(m[2]) > 0) layout.aspectRatio = Number(m[1]) / Number(m[2]);
		return;
	}

	// Grid columns & span
	if (token.startsWith('grid-cols-')) {
		const n = Number(token.slice(10));
		if (Number.isInteger(n) && n >= 1 && n <= 12) layout.gridCols = n;
		return;
	}
	if (token === 'col-span-full') { layout.colSpan = 'full'; return; }
	if (token.startsWith('col-span-')) {
		const n = Number(token.slice(9));
		if (Number.isInteger(n) && n >= 1 && n <= 12) layout.colSpan = n;
		return;
	}

	// Transitions
	if (token in TRANS_PROP_SETS) {
		for (const p of TRANS_PROP_SETS[token]) trans.props.add(p);
		return;
	}
	if (token.startsWith('duration-')) {
		const n = Number(token.slice(9));
		if (Number.isFinite(n) && n >= 0) trans.duration = n;
		return;
	}

	// Shadows & blur (QtQuick.Effects.MultiEffect)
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
		fx.blurEnabled = true;
		fx.blur = BLURS[''];
		fx.blurMax = 32;
		return;
	}
	if (token.startsWith('blur-')) {
		const key = token.slice(5);
		if (key in BLURS) {
			if (key === 'none') {
				delete fx.blurEnabled;
				delete fx.blur;
				delete fx.blurMax;
			} else {
				fx.blurEnabled = true;
				fx.blur = BLURS[key];
				fx.blurMax = 32;
			}
		}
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

	// Layout / anchor shorthands
	if (token === 'inset-0') {
		out['anchors.fill'] = 'parent';
		return;
	}
	if (token.startsWith('inset-')) {
		const n = parseSpacing(token.slice(6), neg);
		if (n !== null) {
			out['anchors.fill'] = 'parent';
			out['anchors.margins'] = n;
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

	// Visibility & clipping
	if (token === 'visible') { out.visible = true; layout.visible = true; return; }
	if (token === 'invisible' || token === 'hidden') { out.visible = false; layout.visible = false; return; }
	if (token === 'overflow-hidden') { out.clip = true; return; }
	if (token === 'overflow-visible') { out.clip = false; return; }

	// Font style
	if (token === 'italic') { out['font.italic'] = true; return; }
	if (token === 'not-italic') { out['font.italic'] = false; return; }
	if (token === 'underline') { out['font.underline'] = true; return; }
	if (token === 'line-through') { out['font.strikeout'] = true; return; }

	// Border bare utility
	if (token === 'border') { out['border.width'] = 1; return; }
	if (token === 'rounded') { out.radius = RADII['']; return; }

	// Min/max width & height (two-segment prefixes)
	if (token.startsWith('min-w-')) {
		const n = parseSpacing(token.slice(6), neg);
		if (n !== null) layout.minWidth = n;
		return;
	}
	if (token.startsWith('max-w-')) {
		const n = parseSpacing(token.slice(6), neg);
		if (n !== null) layout.maxWidth = n;
		return;
	}
	if (token.startsWith('min-h-')) {
		const n = parseSpacing(token.slice(6), neg);
		if (n !== null) layout.minHeight = n;
		return;
	}
	if (token.startsWith('max-h-')) {
		const n = parseSpacing(token.slice(6), neg);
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
			if (rest === 'full') { layout.width = 'full'; return; }
			if (rest === 'auto') { layout.width = null; return; }
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.width = n; layout.width = n; }
			return;
		}
		case 'h': {
			if (rest === 'full') { layout.height = 'full'; return; }
			if (rest === 'auto') { layout.height = null; return; }
			const n = parseSpacing(rest, neg);
			if (n !== null) { out.height = n; layout.height = n; }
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
		case 'rounded': {
			if (rest in RADII) { out.radius = RADII[rest]; return; }
			const arb = parseArbitraryNumber(rest);
			if (arb !== null) out.radius = arb;
			return;
		}
		case 'border': {
			const arb = parseArbitraryNumber(rest);
			if (arb !== null) { out['border.width'] = arb; return; }
			if (/^\d+$/.test(rest)) { out['border.width'] = Number(rest); return; }
			const c = parseColor(rest);
			if (c !== null) out['border.color'] = c;
			return;
		}
		case 'text': {
			if (rest in TEXT_SIZES) { out['font.pixelSize'] = TEXT_SIZES[rest]; return; }
			if (rest in TEXT_ALIGN) { out.horizontalAlignment = TEXT_ALIGN[rest]; return; }
			const arb = parseArbitraryNumber(rest);
			if (arb !== null) { out['font.pixelSize'] = arb; return; }
			const c = parseColor(rest);
			if (c !== null && elementName === 'text') out.color = c;
			return;
		}
		case 'font': {
			if (rest in FONT_WEIGHTS) {
				out['font.weight'] = FONT_WEIGHTS[rest];
				return;
			}
			return;
		}
		case 'tracking': {
			if (rest in TRACKING) out['font.letterSpacing'] = TRACKING[rest];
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

function ensureHoverHandler(element, onChange) {
	if (element.twHover) return;
	const handler = Qt.createQmlObject('import QtQuick\nHoverHandler {}', element.item, 'svelte-qml:hover');
	element.twHover = handler;
	handler.hoveredChanged.connect(onChange);
}

function ensurePressHandler(element, onChange) {
	element.twOnPressChange = onChange;
	// If the element already owns a MouseArea (from onclick etc.), reuse its pressedChanged.
	if (element.mouseArea || element.twTap) return;
	const handler = Qt.createQmlObject('import QtQuick\nTapHandler {}', element.item, 'svelte-qml:tap');
	element.twTap = handler;
	handler.pressedChanged.connect(onChange);
}

let fxWarned = false;
function applyEffects(element, fx) {
	const item = element.item;
	if (!item.layer) return;

	const keys = Object.keys(fx).sort();
	const spec = keys.map((k) => `${k}:${JSON.stringify(fx[k])}`).join(';');
	if (spec === (element.twFxSpec ?? '')) return;

	if (!spec) {
		const prev = element.twFx;
		item.layer.effect = null;
		item.layer.enabled = false;
		element.twFx = null;
		element.twFxSpec = '';
		if (prev) prev.destroy();
		return;
	}

	const qmlProps = keys
		.map((k) => {
			const v = fx[k];
			return `${k}: ${typeof v === 'string' ? JSON.stringify(v) : v}`;
		})
		.join('; ');
	try {
		const prev = element.twFx;
		const comp = Qt.createQmlObject(
			`import QtQuick\nimport QtQuick.Effects\nComponent { MultiEffect { autoPaddingEnabled: true; ${qmlProps} } }`,
			item,
			'svelte-qml:fx'
		);
		item.layer.enabled = true;
		item.layer.effect = comp;
		element.twFx = comp;
		element.twFxSpec = spec;
		if (prev) prev.destroy();
	} catch (err) {
		if (!fxWarned) {
			fxWarned = true;
			console.warn('svelte-qml: MultiEffect unavailable:', err?.message ?? err);
		}
	}
}

function animateProp(element, key, value, duration) {
	const path = key.split('.');
	let target = element.item;
	for (const part of path.slice(0, -1)) target = target[part];
	const prop = path[path.length - 1];

	if (!element.twAnims) element.twAnims = new Map();
	let anim = element.twAnims.get(key);
	if (!anim) {
		const type = COLOR_TRANS_PROPS.has(key) ? 'ColorAnimation' : 'NumberAnimation';
		anim = Qt.createQmlObject(
			`import QtQuick\n${type} { easing.type: Easing.OutCubic }`,
			element.item,
			'svelte-qml:anim'
		);
		anim.target = target;
		anim.property = prop;
		element.twAnims.set(key, anim);
	}
	anim.duration = duration;
	anim.to = value;
	anim.restart();
}

function matchesVariant(variant, state) {
	if (variant === 'hover') return state.hovered;
	if (variant === 'active') return state.pressed;
	if (variant in BREAKPOINTS) return state.vpWidth >= BREAKPOINTS[variant];
	return false;
}

function splitVariants(rawToken) {
	const parts = rawToken.split(':');
	if (parts.length === 1) return { variants: [], base: rawToken };
	return { variants: parts.slice(0, -1), base: parts[parts.length - 1] };
}

export function applyClasses(element, assign) {
	const raw = flattenClass(element.attributes.class);
	const tokens = raw ? raw.trim().split(/\s+/) : [];

	const parsed = tokens.map(splitVariants);
	const hasHover = parsed.some((p) => p.variants.includes('hover'));
	const hasActive = parsed.some((p) => p.variants.includes('active'));
	const hasResponsive = parsed.some((p) => p.variants.some((v) => v in BREAKPOINTS));

	if (hasHover) {
		ensureHoverHandler(element, () => applyClasses(element, assign));
	}
	if (hasActive) {
		ensurePressHandler(element, () => applyClasses(element, assign));
	}
	if (hasResponsive && !element.twCleanupResize) {
		element.twCleanupResize = onViewportResize(() => applyClasses(element, assign));
	}

	const state = {
		hovered: Boolean(element.twHover?.hovered),
		pressed: Boolean(element.mouseArea?.pressed || element.twTap?.pressed),
		vpWidth: getViewportWidth()
	};

	const next = {};
	const layout = {};
	const fx = {};
	const trans = { props: new Set(), duration: 150 };

	for (const { variants, base } of parsed) {
		if (variants.length > 0 && !variants.every((v) => matchesVariant(v, state))) continue;
		parseToken(base, element.name, next, layout, fx, trans);
	}
	element.layout = layout;

	if (!element.twDefaults) element.twDefaults = new Map();
	if (!element.twDeferred) element.twDeferred = new Map();
	element.twDeferred.clear();

	const canAnimate = Boolean(element.twMounted) && trans.props.size > 0 && trans.duration > 0;

	// Reset properties previously set by `class` that are no longer present.
	for (const [key, defaultValue] of element.twDefaults) {
		if (!(key in next)) {
			if (!(key in element.attributes)) {
				if (canAnimate && trans.props.has(key) && defaultValue !== 'parent') {
					animateProp(element, key, defaultValue, trans.duration);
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
			element.twDefaults.set(key, current.value);
		}
		if (value === 'parent') {
			element.twDeferred.set(key, value);
			if (!element.item.parent) continue;
		}
		if (canAnimate && trans.props.has(key) && value !== 'parent' && current.value !== value) {
			animateProp(element, key, value, trans.duration);
		} else {
			assign(element, key, value);
		}
	}

	applyEffects(element, fx);
	element.twMounted = true;
	scheduleLayout();
}

export function applyDeferredClasses(element, assign) {
	if (!element.twDeferred) return;
	for (const [key, value] of element.twDeferred) {
		if (key in element.attributes) continue;
		assign(element, key, value);
	}
}

