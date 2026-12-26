// The colors behind names such as `bg-background` and `text-primary-foreground`.
// The names are shadcn's. They are worked out from a few base colors the way
// Matter's SwbTheme and SwbPalette do it, so an app ported from it matches.

const BASE = {
	light: {
		accent: '#000000', selection: '#f5f5f5', muted: '#737373', background: '#ffffff', foreground: '#000000',
		dark_background: '#f5f5f5', lighter_background: '#e8e8e8', ring: '#a1a1a1',
		red: '#e7000b', green: '#008000', yellow: '#a16207', blue: '#0066cc', cyan: '#0e7490', magenta: '#9333ea', orange: '#c2410c', brown: '#78350f'
	},
	dark: {
		accent: '#e5e5e5', selection: '#262626', muted: '#a1a1a1', background: '#0a0a0a', foreground: '#fafafa',
		dark_background: '#080808', lighter_background: '#171717', ring: '#737373',
		red: '#ff6467', green: '#80bc88', yellow: '#fbcb97', blue: '#80aee7', cyan: '#5f8787', magenta: '#c498d2', orange: '#e78a53', brown: '#875436'
	}
};

const HUES = ['red', 'green', 'yellow', 'blue', 'cyan', 'magenta', 'orange', 'brown'];
/** The names of colors that text is drawn on. The text's own is `<name>-foreground`. */
const SURFACES = ['card', 'popover', 'primary', 'secondary', 'muted', 'accent', 'destructive'];

export const COLOR_NAMES = [
	'background', 'foreground',
	...SURFACES,
	...SURFACES.map((name) => `${name}-foreground`),
	'border', 'input', 'ring',
	'sidebar', 'sidebar-foreground', 'sidebar-primary', 'sidebar-primary-foreground',
	'sidebar-accent', 'sidebar-accent-foreground', 'sidebar-border', 'sidebar-ring',
	...HUES
];

/** `#abc` or `#aabbcc` as `#aabbcc`; null for anything else. */
export function toHex(value) {
	const text = String(value).toLowerCase();
	if (/^#[0-9a-f]{6}$/.test(text)) return text;
	if (/^#[0-9a-f]{3}$/.test(text)) return `#${[...text.slice(1)].map((c) => c + c).join('')}`;
	return null;
}

const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const fromChannels = (list) => `#${list.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

function mix(a, b, amount) {
	const to = channels(b);
	return fromChannels(channels(a).map((n, i) => n + (to[i] - n) * amount));
}

function luminance(hex) {
	const [r, g, b] = channels(hex).map((n) => {
		const v = n / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast, from 1 to 21. */
export function contrast(a, b) {
	const x = luminance(a);
	const y = luminance(b);
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const READABLE = 4.5;

/** Black or white, whichever reads better. One of them always reaches 4.5. */
const onColor = (hex) => (contrast('#000000', hex) >= contrast('#ffffff', hex) ? '#000000' : '#ffffff');

/** `text` if it can be read on `surface`, or else black or white. */
const readable = (text, surface) => (contrast(text, surface) >= READABLE ? text : onColor(surface));

/** Desktop themes often have a muted color or a red too faint for text: move it toward the text color. */
function readableOn(ink, surfaces, foreground) {
	for (let step = 0; step < 20; step++) {
		const color = mix(ink, foreground, step / 20);
		if (surfaces.every((surface) => contrast(color, surface) >= READABLE)) return color;
	}
	return readable(foreground, surfaces[0]);
}

/** Some desktop themes have a hover color that can't be told from the background. */
function visible(hover, surface, foreground) {
	if (contrast(hover, surface) >= 1.08) return hover;
	let color = hover;
	for (let step = 1; step < 20 && contrast(color, surface) < 1.15; step++) color = mix(surface, foreground, step / 20);
	return color;
}

/** Whether a color is close to black, white or grey. */
function isGrey(hex) {
	const c = channels(hex);
	return Math.max(...c) - Math.min(...c) < 32;
}

/**
 * The color for selected text: `primary`, or a blue if that is close to black,
 * white or grey. A near-black highlight can't be seen on a dark message bubble.
 */
export function selectionColor(primary, blue) {
	const usable = [primary, blue].find((color) => toHex(color) === null || !isGrey(toHex(color)));
	return usable ?? '#3b82f6';
}

/**
 * Every named color.
 *
 * @param {'light' | 'dark'} scheme
 * @param {Record<string, string>} [base]  the system's colors, named as in Omarchy's colors.toml
 * @param {Record<string, string>} [own]   the app's colors, by the names above
 */
export function buildColors(scheme, base = {}, own = {}) {
	const b = { ...BASE[scheme], ...base };
	const dark = scheme === 'dark';
	const muted = mix(b.background, b.foreground, 0.07);
	const popover = dark ? mix(b.background, '#000000', 1 - 1 / 1.12) : b.background;
	const hover = visible(dark ? b.lighter_background : b.dark_background, b.background, b.foreground);
	const line = mix(b.background, b.muted, dark ? 0.35 : 0.45);
	const colors = {
		background: b.background,
		foreground: b.foreground,
		card: mix(b.background, b.foreground, 0.03),
		popover,
		primary: b.accent,
		secondary: b.selection,
		muted,
		// shadcn's `accent` is a soft hover color. The system's accent is `primary`.
		accent: hover,
		destructive: readableOn(b.red, [popover, hover], b.foreground),
		border: line,
		input: line,
		ring: b.ring,
		'muted-foreground': readableOn(b.muted, [muted, hover], b.foreground)
	};
	for (const hue of HUES) colors[hue] = b[hue];
	Object.assign(colors, own);

	if (!own.foreground) colors.foreground = readable(colors.foreground, colors.background);
	for (const name of SURFACES) {
		const text = `${name}-foreground`;
		if (own[text]) continue;
		colors[text] = name === 'primary' || name === 'destructive' ? onColor(colors[name]) : readable(colors[text] ?? colors.foreground, colors[name]);
	}

	// A sidebar follows the rest, so an app that only changes `primary` gets that here too.
	colors.sidebar ??= colors.card;
	colors['sidebar-accent'] ??= visible(colors.accent, colors.sidebar, colors.foreground);
	for (const [name, like] of [['', 'foreground'], ['-accent', 'accent-foreground']]) {
		colors[`sidebar${name}-foreground`] ??= readable(colors[like], colors[`sidebar${name}`]);
	}
	for (const name of ['primary', 'border', 'ring']) colors[`sidebar-${name}`] ??= colors[name];
	colors['sidebar-primary-foreground'] ??= onColor(colors['sidebar-primary']);
	return colors;
}

/** The colors as CSS variables, with the older names some code still uses. */
export function toVars(colors) {
	const vars = {};
	for (const name of COLOR_NAMES) vars[`--color-${name}`] = colors[name];
	vars['--color-surface'] = colors.card;
	vars['--color-border-active'] = colors.primary;
	vars['--color-border-inactive'] = colors.border;
	return vars;
}

/**
 * Omarchy's colors.toml: flat `key = "value"` lines.
 *
 * @returns {{ scheme: 'light' | 'dark', base: Record<string, string> } | null} null if it has no usable colors
 */
export function parseOmarchy(text) {
	const base = {};
	let mode = null;
	for (const line of text.split('\n')) {
		const m = /^\s*([a-z0-9_]+)\s*=\s*(["']?)(#[0-9a-fA-F]{6}|light|dark)\2\s*(#.*)?$/.exec(line);
		if (!m) continue;
		if (m[3][0] === '#') base[m[1]] = m[3].toLowerCase();
		else if (m[1] === 'mode' || m[1] === 'theme_type') mode ??= m[3];
	}
	if (!base.background || !base.foreground) return null;
	const [r, g, b] = channels(base.background);
	return { scheme: mode ?? (r + g + b > 382 ? 'light' : 'dark'), base };
}
