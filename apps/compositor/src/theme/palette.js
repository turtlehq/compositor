// Runtime Horizon palette: turns the desktop (Omarchy) theme into the flat
// layout's L0-L3 ladder and glass tokens. Every Svelte class references the
// tokens as `var(--hl-*)`, so updating the variables restyles the live stage
// without rebuilding any template.
import {
	HL as HL_DEFAULT,
	HL_GLASS as HL_GLASS_DEFAULT,
	HL_NESTED as HL_NESTED_DEFAULT,
	HORIZON_METRICS,
	MOTION,
	TURTLE_MARK_SRC,
	WALLPAPER_SRC
} from './tokens.js';
import { setThemeTokens } from '@turtle/svelte-qml/css-vars.js';

export { HORIZON_METRICS, MOTION, TURTLE_MARK_SRC };
export { WALLPAPER_SRC };

function kebab(name) {
	return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

const HL_KEYS = [
	'panel', 'frame', 'fg', 'muted', 'accent', 'toneSuccess', 'toneWarning', 'toneDanger',
	'textInverted', 'layer0', 'layer1', 'layer2', 'layer3muted', 'layer3', 'layer3hover',
	'tabActiveBg', 'toolbarBg', 'wellDim', 'popover', 'glassBase', 'glassScrim'
];
const GLASS_KEYS = [
	'layer1', 'layer2', 'layer3', 'layer3Dim', 'layer3muted', 'layer3hover', 'tabActiveBg', 'toolbarBg',
	'borderLayer1', 'borderLayer2', 'borderSubtle', 'borderHover', 'rim', 'rimFocused',
	'rimTop', 'rimTopFocused', 'solidRim', 'solidRimFocused', 'solidRimTop',
	'solidRimTopFocused', 'popover'
];
const NESTED_KEYS = ['layer2', 'layer3', 'layer3Dim', 'tabActiveBg'];

function entries(keys, prefix) {
	const out = {};
	for (const key of keys) out[key] = `${prefix}${kebab(key)}`;
	return out;
}

function varsOf(table) {
	const out = {};
	for (const key of Object.keys(table)) out[key] = `var(${table[key]})`;
	return out;
}

/** CSS custom-property names for each Horizon token. */
export const HL_VAR = entries(HL_KEYS, '--hl-');
export const GLASS_VAR = entries(GLASS_KEYS, '--hl-glass-');
export const NESTED_VAR = {
	solid: entries(NESTED_KEYS, '--hl-nested-solid-'),
	glass: entries(NESTED_KEYS, '--hl-nested-glass-')
};

/** The same token objects templates interpolate, pointing at CSS variables. */
export const HL = varsOf(HL_VAR);
export const HL_GLASS = varsOf(GLASS_VAR);
export const HL_NESTED = {
	solid: varsOf(NESTED_VAR.solid),
	glass: varsOf(NESTED_VAR.glass)
};

function channels(hex) {
	return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
}

function toHex(list) {
	return `#${list.map((n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')).join('')}`;
}

export function mix(a, b, amount) {
	const from = channels(a);
	const to = channels(b);
	return toHex(from.map((n, i) => n + (to[i] - n) * amount));
}

function luminance(hex) {
	const [r, g, b] = channels(hex).map((n) => {
		const v = n / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
	const x = luminance(a);
	const y = luminance(b);
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function onColor(hex) {
	return contrast('#000000', hex) >= contrast('#ffffff', hex) ? '#000000' : '#ffffff';
}

function alphaQml(hex, pct) {
	const a = Math.round((Math.max(0, Math.min(100, pct)) / 100) * 255)
		.toString(16)
		.padStart(2, '0');
	return `#${a}${hex.slice(1)}`;
}

/** The original Horizon Dusk palette (used by the "Horizon Dusk" preset). */
export function horizonDuskPalette() {
	return {
		HL: { ...HL_DEFAULT },
		HL_GLASS: { ...HL_GLASS_DEFAULT },
		HL_NESTED: { solid: { ...HL_NESTED_DEFAULT.solid }, glass: { ...HL_NESTED_DEFAULT.glass } }
	};
}

// Turtle brand tokens (company/brand/system/tokens.css). Light is the left
// value of each light-dark() pair, dark the right.
const TURTLE_BRAND = {
	light: {
		brand: '#4f8a74',
		brandWeak: '#eaf3ef',
		grey1: '#fbfbfb', grey2: '#ffffff', grey3: '#f5f5f5', grey4: '#eeeeee',
		grey5: '#e0e0e0', grey6: '#d2d2d2', grey8: '#6b6b6b', grey9: '#5c5c5c',
		grey11: '#161616',
		surface0: '#ebebeb', surface1: '#f0f0f0', surface2: '#f5f5f5', surface3: '#fafafa',
		surfaceActive: '#ffffff', nested2: '#f8f8f8', nested3: '#fdfdfd',
		statusOk: '#239f50', statusDegraded: '#eb980a', statusOutage: '#db2424',
		// Glass surfaces are always white-alpha; the smoky dark scrim is separate.
		glassSurface: '#ffffff', glassSurface1: 36, glassSurface2: 52, glassSurface3: 72, glassActive: 88,
		textInverted: '#ffffff'
	},
	dark: {
		brand: '#7cbfa6',
		brandWeak: '#16241f',
		grey1: '#0c0c0c', grey2: '#161616', grey3: '#1a1a1a', grey4: '#242424',
		grey5: '#2e2e2e', grey6: '#4b4b4b', grey8: '#8f8f8f', grey9: '#aeaeae',
		grey11: '#fafafa',
		surface0: '#060606', surface1: '#111111', surface2: '#191919', surface3: '#222222',
		surfaceActive: '#2b2b2b', nested2: '#202020', nested3: '#292929',
		statusOk: '#54d483', statusDegraded: '#f4b434', statusOutage: '#ed5a5a',
		glassSurface: '#ffffff', glassSurface1: 2.5, glassSurface2: 4.5, glassSurface3: 7, glassActive: 10,
		textInverted: '#0c0c0c'
	}
};

/**
 * The default Turtle palette: brand surfaces, neutrals, mark green and glass
 * alpha steps, honoring the active color scheme.
 */
export function turtlePalette(scheme = 'dark') {
	const dark = scheme !== 'light';
	const t = dark ? TURTLE_BRAND.dark : TURTLE_BRAND.light;
	const HL = {
		panel: t.surface2,
		frame: t.grey5,
		fg: t.grey11,
		muted: t.grey8,
		accent: t.brand,
		toneSuccess: t.statusOk,
		toneWarning: t.statusDegraded,
		toneDanger: t.statusOutage,
		textInverted: t.textInverted,
		layer0: t.surface0,
		layer1: t.surface1,
		layer2: t.surface2,
		layer3muted: dark ? mix(t.surface3, t.grey5, 0.25) : mix(t.surface3, t.grey3, 0.5),
		layer3: t.surface3,
		layer3hover: dark ? mix(t.surface3, t.grey11, 0.09) : t.grey4,
		tabActiveBg: t.surfaceActive,
		toolbarBg: mix(t.surface0, t.surface2, 0.5),
		wellDim: dark ? mix(t.surface2, '#000000', 0.12) : t.surface1,
		popover: t.grey2,
		glassBase: t.surface0,
		glassScrim: dark ? '#000000' : '#ffffff'
	};

	const HL_GLASS = {
		layer1: alphaQml(t.glassSurface, t.glassSurface1),
		layer2: alphaQml(t.glassSurface, t.glassSurface2),
		layer3: alphaQml(t.glassSurface, t.glassSurface3),
		layer3Dim: alphaQml(t.glassSurface, Math.max(1, t.glassSurface3 - 2)),
		layer3muted: alphaQml(t.glassSurface, Math.max(1, t.glassSurface2 - 2)),
		layer3hover: alphaQml(t.glassSurface, Math.min(96, t.glassSurface3 + 4)),
		tabActiveBg: alphaQml(t.glassSurface, t.glassActive),
		// Light glass panes already composite near white, so a lower white-alpha
		// toolbar disappears into the well. Use the solid light toolbar fill there.
		toolbarBg: dark ? alphaQml(t.glassSurface, t.glassSurface2 / 2) : HL.toolbarBg,
		borderLayer1: alphaQml(t.grey11, dark ? 14 : 12),
		borderLayer2: alphaQml(t.grey11, dark ? 13 : 11),
		borderSubtle: alphaQml(t.grey11, dark ? 11 : 10),
		borderHover: alphaQml(t.grey11, dark ? 24 : 20),
		rim: alphaQml(t.grey11, dark ? 18 : 14),
		rimFocused: alphaQml(t.grey11, dark ? 26 : 20),
		rimTop: alphaQml(t.grey11, dark ? 20 : 15),
		rimTopFocused: alphaQml(t.grey11, dark ? 28 : 22),
		solidRim: alphaQml(t.grey11, dark ? 14 : 12),
		solidRimFocused: alphaQml(t.grey11, dark ? 22 : 18),
		solidRimTop: alphaQml(t.grey11, dark ? 16 : 13),
		solidRimTopFocused: alphaQml(t.grey11, dark ? 24 : 19),
		popover: t.grey2
	};

	const HL_NESTED = {
		solid: {
			layer2: t.nested2,
			layer3: t.nested3,
			layer3Dim: dark ? mix(t.nested2, '#000000', 0.08) : mix(t.nested2, t.grey3, 0.5),
			tabActiveBg: dark ? mix(t.nested3, t.grey11, 0.08) : t.surfaceActive
		},
		glass: {
			layer2: alphaQml(t.glassSurface, Math.min(96, t.glassSurface2 + 2)),
			layer3: alphaQml(t.glassSurface, Math.min(96, t.glassSurface3 + 2)),
			layer3Dim: alphaQml(t.glassSurface, t.glassSurface3),
			tabActiveBg: alphaQml(t.glassSurface, Math.min(96, t.glassActive + 2))
		}
	};

	return { HL, HL_GLASS, HL_NESTED, scheme: dark ? 'dark' : 'light', derivedFrom: 'turtle' };
}

/**
 * Derive a Horizon palette from desktop theme colors (the shape returned by
 * `buildColors`, e.g. Omarchy's background/foreground/accent/muted).
 */
export function paletteFromSystem(scheme = 'dark', colors = {}) {
	const dark = scheme !== 'light';
	const bg = colors.background ?? (dark ? '#161414' : '#f5f3f0');
	const fg = colors.foreground ?? (dark ? '#ece7e2' : '#1a1817');
	const accent = colors.primary ?? (dark ? '#5ab6f8' : '#2563eb');
	const muted = colors['muted-foreground'] ?? mix(fg, bg, dark ? 0.38 : 0.42);
	const frame = colors.border ?? mix(bg, fg, dark ? 0.34 : 0.28);
	const danger = colors.destructive ?? colors.red ?? (dark ? '#f06a62' : '#c0392b');
	const success = colors.green ?? (dark ? '#56c271' : '#2f8f4e');
	const warning = colors.yellow ?? (dark ? '#e0ad48' : '#a16207');

	// Dark mixes toward black at the back and toward the light foreground inward.
	// Light keeps the same luminance climb: back steps toward black, front toward white.
	const layer0 = dark ? mix(bg, '#000000', 0.36) : mix(bg, '#000000', 0.08);
	const layer1 = dark ? mix(bg, '#000000', 0.18) : mix(bg, '#000000', 0.04);
	const layer2 = dark ? mix(bg, fg, 0.07) : bg;
	const layer3muted = dark ? mix(bg, fg, 0.105) : mix(bg, '#ffffff', 0.28);
	const layer3 = dark ? mix(bg, fg, 0.14) : mix(bg, '#ffffff', 0.5);
	const layer3hover = dark ? mix(bg, fg, 0.18) : mix(layer3, fg, 0.06);
	const tabActiveBg = dark ? mix(bg, fg, 0.23) : mix(bg, '#ffffff', 0.82);
	const wellDim = dark ? mix(layer3, '#000000', 0.14) : mix(layer3, '#000000', 0.05);
	const popover = dark ? mix(bg, '#000000', 0.12) : mix(bg, '#ffffff', 0.55);

	const HL = {
		panel: layer2,
		frame,
		fg,
		muted,
		accent,
		toneSuccess: success,
		toneWarning: warning,
		toneDanger: danger,
		textInverted: contrast('#000000', accent) >= contrast('#ffffff', accent) ? '#0c0c0c' : '#ffffff',
		layer0,
		layer1,
		layer2,
		layer3muted,
		layer3,
		layer3hover,
		tabActiveBg,
		toolbarBg: mix(layer0, layer2, 0.5),
		wellDim,
		popover,
		glassBase: layer0,
		glassScrim: dark ? '#000000' : '#ffffff'
	};

	const HL_GLASS = {
		layer1: alphaQml(fg, 3.5),
		layer2: alphaQml(fg, 5.5),
		layer3: alphaQml(fg, 7),
		layer3Dim: alphaQml(fg, 6),
		layer3muted: alphaQml(fg, 4.5),
		layer3hover: alphaQml(fg, 10),
		tabActiveBg: alphaQml(fg, 14),
		toolbarBg: alphaQml(fg, 2.75),
		borderLayer1: alphaQml(fg, 14),
		borderLayer2: alphaQml(fg, 13),
		borderSubtle: alphaQml(fg, 11),
		borderHover: alphaQml(fg, 24),
		rim: alphaQml(fg, 20),
		rimFocused: alphaQml(fg, 28),
		rimTop: alphaQml(fg, 22),
		rimTopFocused: alphaQml(fg, 30),
		solidRim: alphaQml(fg, 16),
		solidRimFocused: alphaQml(fg, 24),
		solidRimTop: alphaQml(fg, 18),
		solidRimTopFocused: alphaQml(fg, 26),
		popover
	};

	const HL_NESTED = {
		solid: {
			layer2: dark ? mix(layer2, fg, 0.05) : mix(layer2, '#ffffff', 0.35),
			layer3: dark ? mix(layer3, fg, 0.08) : mix(layer3, '#ffffff', 0.4),
			layer3Dim: dark ? mix(layer3, '#000000', 0.08) : mix(mix(layer3, '#ffffff', 0.4), '#000000', 0.04),
			tabActiveBg: dark ? mix(tabActiveBg, fg, 0.06) : mix(tabActiveBg, '#ffffff', 0.4)
		},
		glass: {
			layer2: alphaQml(fg, 8.5),
			layer3: alphaQml(fg, 10.5),
			layer3Dim: alphaQml(fg, 9.2),
			tabActiveBg: alphaQml(fg, 18)
		}
	};

	return { HL, HL_GLASS, HL_NESTED, scheme, derivedFrom: 'system' };
}

// QML reads 8-digit hex as #AARRGGBB and CSS as #RRGGBBAA. Published palette
// variables target CSS on the web and QML's color type on the desktop host.
function cssColor(value) {
	if (typeof value !== 'string' || !/^#[0-9a-fA-F]{8}$/.test(value)) return value;
	return `#${value.slice(3)}${value.slice(1, 3)}`;
}

function isWebHost() {
	return typeof document !== 'undefined' && typeof Qt === 'undefined';
}

/** Flatten a palette to the CSS custom properties set on the theme root. */
export function paletteVars(palette) {
	const out = {};
	const web = isWebHost();
	const color = (value) => (web ? cssColor(value) : value);
	for (const key of HL_KEYS) out[HL_VAR[key]] = color(palette.HL[key]);
	for (const key of GLASS_KEYS) out[GLASS_VAR[key]] = color(palette.HL_GLASS[key]);
	for (const key of NESTED_KEYS) {
		out[NESTED_VAR.solid[key]] = color(palette.HL_NESTED.solid[key]);
		out[NESTED_VAR.glass[key]] = color(palette.HL_NESTED.glass[key]);
	}
	return out;
}

export function applyHorizonPalette(palette) {
	setThemeTokens(paletteVars(palette));
	return palette;
}

/**
 * Keep only safe CSS custom-property overrides (`--*` keys with scalar values).
 * These sit on top of the palette and let a user restyle token-driven UI parts.
 */
export function sanitizeCssVars(raw) {
	const out = {};
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
	for (const [key, value] of Object.entries(raw)) {
		if (!/^--[a-zA-Z0-9_-]+$/.test(key)) continue;
		if (typeof value !== 'string' && typeof value !== 'number') continue;
		const text = String(value).trim();
		if (!text || text.length > 160) continue;
		out[key] = text;
	}
	return out;
}

export function applyHorizonCssVars(overrides) {
	const vars = sanitizeCssVars(overrides);
	if (Object.keys(vars).length > 0) setThemeTokens(vars);
	return vars;
}

export const WALLPAPER_OPTIONS = [
	{ id: 'black', label: 'Solid', asset: 'solid-black.png' },
	{ id: 'mountain', label: 'Mountain Dusk', asset: 'mountain-dusk.jpg' },
	{ id: 'turtle', label: 'Turtle Logo', asset: 'turtle-logo.png' },
	{ id: 'vignette', label: 'Vignette Matrix', asset: 'vignette-dot-matrix.png' },
	{ id: 'osaka', label: 'Osaka Jade', asset: 'osaka-jade.png' },
	{ id: 'system', label: 'Desktop wallpaper', asset: null }
];

function bundleAsset(asset) {
	const path = `apps/compositor/assets/${asset}`;
	return typeof Qt !== 'undefined' && typeof Qt.resolvedUrl === 'function'
		? Qt.resolvedUrl(path)
		: `/apps/compositor/assets/${asset}`;
}

function solidBedAsset(scheme = 'dark') {
	return scheme === 'light' ? 'solid-light.png' : 'solid-black.png';
}

/** Resolve a wallpaper option id to a QML image source. The default solid bed follows the scheme. */
export function wallpaperSource(id, systemBackground = null, scheme = 'dark') {
	const option = WALLPAPER_OPTIONS.find((item) => item.id === id) ?? WALLPAPER_OPTIONS[0];
	if (option.id === 'black') return bundleAsset(solidBedAsset(scheme));
	if (option.asset) return bundleAsset(option.asset);
	if (systemBackground) return systemBackground;
	return bundleAsset(solidBedAsset(scheme));
}
