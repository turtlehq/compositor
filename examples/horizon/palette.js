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
import { setThemeTokens } from '../../src/css-vars.js';

export { HORIZON_METRICS, MOTION, TURTLE_MARK_SRC };
export { WALLPAPER_SRC };

function kebab(name) {
	return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

const HL_KEYS = [
	'panel', 'frame', 'fg', 'muted', 'accent', 'toneSuccess', 'toneWarning', 'toneDanger',
	'textInverted', 'layer0', 'layer1', 'layer2', 'layer3muted', 'layer3', 'layer3hover',
	'tabActiveBg', 'wellDim', 'popover', 'glassBase', 'glassScrim'
];
const GLASS_KEYS = [
	'layer1', 'layer2', 'layer3', 'layer3Dim', 'layer3muted', 'layer3hover', 'tabActiveBg',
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

	const layer0 = dark ? mix(bg, '#000000', 0.36) : mix(bg, fg, 0.05);
	const layer1 = dark ? mix(bg, '#000000', 0.18) : mix(bg, fg, 0.025);
	const layer2 = dark ? mix(bg, fg, 0.07) : mix(bg, fg, 0.005);
	const layer3muted = dark ? mix(bg, fg, 0.105) : mix(bg, fg, 0.055);
	const layer3 = dark ? mix(bg, fg, 0.14) : mix(bg, fg, 0.085);
	const layer3hover = dark ? mix(bg, fg, 0.18) : mix(bg, fg, 0.12);
	const tabActiveBg = dark ? mix(bg, fg, 0.23) : mix(bg, fg, 0.16);
	const wellDim = dark ? mix(layer3, '#000000', 0.14) : mix(layer3, fg, 0.02);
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
		wellDim,
		popover,
		glassBase: layer0,
		glassScrim: '#000000'
	};

	const HL_GLASS = {
		layer1: alphaQml(fg, 3.5),
		layer2: alphaQml(fg, 5.5),
		layer3: alphaQml(fg, 7),
		layer3Dim: alphaQml(fg, 6),
		layer3muted: alphaQml(fg, 4.5),
		layer3hover: alphaQml(fg, 10),
		tabActiveBg: alphaQml(fg, 14),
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
			layer2: dark ? mix(layer2, fg, 0.05) : mix(bg, fg, 0.03),
			layer3: dark ? mix(layer3, fg, 0.08) : mix(bg, fg, 0.11),
			layer3Dim: dark ? mix(layer3, '#000000', 0.08) : mix(bg, fg, 0.09),
			tabActiveBg: dark ? mix(tabActiveBg, fg, 0.06) : mix(bg, fg, 0.2)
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

/** Flatten a palette to the CSS custom properties set on the theme root. */
export function paletteVars(palette) {
	const vars = {};
	for (const key of HL_KEYS) vars[HL_VAR[key]] = palette.HL[key];
	for (const key of GLASS_KEYS) vars[GLASS_VAR[key]] = palette.HL_GLASS[key];
	for (const key of NESTED_KEYS) {
		vars[NESTED_VAR.solid[key]] = palette.HL_NESTED.solid[key];
		vars[NESTED_VAR.glass[key]] = palette.HL_NESTED.glass[key];
	}
	return vars;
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
	{ id: 'mountain', label: 'Mountain Dusk', asset: 'mountain-dusk.jpg' },
	{ id: 'turtle', label: 'Turtle Logo', asset: 'turtle-logo.png' },
	{ id: 'vignette', label: 'Vignette Matrix', asset: 'vignette-dot-matrix.png' },
	{ id: 'osaka', label: 'Osaka Jade', asset: 'osaka-jade.png' },
	{ id: 'system', label: 'Desktop wallpaper', asset: null }
];

function bundleAsset(asset) {
	const path = `examples/horizon/assets/${asset}`;
	return typeof Qt !== 'undefined' && typeof Qt.resolvedUrl === 'function'
		? Qt.resolvedUrl(path)
		: `/examples/horizon/assets/${asset}`;
}

/** Resolve a wallpaper option id to a QML image source. */
export function wallpaperSource(id, systemBackground = null) {
	const option = WALLPAPER_OPTIONS.find((item) => item.id === id) ?? WALLPAPER_OPTIONS[0];
	if (option.asset) return bundleAsset(option.asset);
	if (systemBackground) return systemBackground;
	return bundleAsset(WALLPAPER_OPTIONS[0].asset);
}
