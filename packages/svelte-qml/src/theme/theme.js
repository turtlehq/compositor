// The theme in use: what the system says, under what the app asks for.
import { buildColors, COLOR_NAMES, toHex, toVars } from './colors.js';
import { setThemeTokens } from '../css-vars.js';

const SCHEMES = ['light', 'dark'];

// What a reader (system.js, system-web.js) last found. `base` holds a whole
// desktop theme and only fits its own scheme; `accent` fits both.
let system = { scheme: null, accent: null, base: null, background: null };
let app = { scheme: 'system', colors: {}, system: true };

let theme = { scheme: 'dark', colors: buildColors('dark') };
let lastBackground = null;
const listeners = new Set();

function update() {
	const from = app.system ? system : { scheme: null, accent: null, base: null, background: null };
	const scheme = app.scheme === 'system' ? from.scheme ?? 'dark' : app.scheme;
	const accent = from.accent ?? from.base?.accent;
	const base = from.base && from.scheme === scheme ? from.base : accent ? { accent } : {};
	const { light, dark, ...both } = app.colors;
	const colors = buildColors(scheme, base, { ...both, ...{ light, dark }[scheme] });
	const background = from.background ?? null;

	const same = scheme === theme.scheme && background === lastBackground && COLOR_NAMES.every((name) => colors[name] === theme.colors[name]);
	if (same) return;
	lastBackground = background;
	theme = { scheme, colors };
	// Elements using a color name follow this; see applyClasses in tw.js.
	setThemeTokens(toVars(colors));
	for (const fn of [...listeners]) fn(theme);
}

export function setSystemTheme({ scheme = null, accent = null, base = null, background = null }) {
	system = { scheme, accent, base, background };
	update();
}

/** The desktop's own colors and wallpaper, before the app's overrides. */
export function getSystemTheme() {
	return {
		scheme: system.scheme,
		accent: system.accent,
		base: system.base ? { ...system.base } : null,
		background: system.background
	};
}

function checkColors(colors) {
	const checked = {};
	for (const [name, value] of Object.entries(colors)) {
		if (!COLOR_NAMES.includes(name)) throw new TypeError(`setTheme: there is no color called '${name}'. The names are ${COLOR_NAMES.join(', ')}`);
		checked[name] = toHex(value);
		if (!checked[name]) throw new TypeError(`setTheme: ${name} must look like #1a2b3c, not '${value}'`);
	}
	return checked;
}

/**
 * Change what the app wants; anything left out stays as it was.
 *
 * @param {object} options
 * @param {'system' | 'light' | 'dark'} [options.scheme]  'system' is the default
 * @param {object} [options.colors]  the app's own, such as `{ primary: '#e11d48' }`. Put colors
 *   for one scheme under `light` or `dark`. This replaces all the colors set before
 * @param {boolean} [options.system]  false ignores the system's scheme and colors
 */
export function setTheme(options) {
	const next = { ...app };
	if (options.scheme !== undefined) {
		if (options.scheme !== 'system' && !SCHEMES.includes(options.scheme)) throw new TypeError(`setTheme: scheme must be 'system', 'light' or 'dark', not '${options.scheme}'`);
		next.scheme = options.scheme;
	}
	if (options.colors !== undefined) {
		const { light = {}, dark = {}, ...both } = options.colors;
		next.colors = { ...checkColors(both), light: checkColors(light), dark: checkColors(dark) };
	}
	if (options.system !== undefined) next.system = Boolean(options.system);
	app = next;
	update();
}

/** @returns {{ scheme: 'light' | 'dark', colors: Record<string, string> }} what is in use now */
export function getTheme() {
	return { scheme: theme.scheme, colors: { ...theme.colors } };
}

/** Calls `fn` after each change. Returns a function that stops it. */
export function onThemeChange(fn) {
	listeners.add(fn);
	return () => listeners.delete(fn);
}
