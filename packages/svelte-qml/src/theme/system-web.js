// Follows the browser's light or dark mode, and gives Tailwind the color names.
import { COLOR_NAMES, toVars } from './colors.js';
import { getTheme, onThemeChange, setSystemTheme } from './theme.js';

/**
 * The color names for a Tailwind 3 config, for a page that builds its own CSS.
 * With Tailwind's browser script, watchSystem adds them itself.
 */
export function tailwindColors() {
	const colors = {};
	for (const name of COLOR_NAMES) {
		// DEFAULT, so that `red` doesn't take the place of `red-500`.
		colors[name] = { DEFAULT: `color-mix(in srgb, var(--color-${name}) calc(<alpha-value> * 100%), transparent)` };
	}
	return colors;
}

function show({ scheme, colors }) {
	const root = document.documentElement;
	root.dataset.scheme = scheme;
	for (const [name, value] of Object.entries(toVars(colors))) root.style.setProperty(name, value);
}

export function watchSystem() {
	const { tailwind } = window;
	if (tailwind) {
		const config = tailwind.config ?? {};
		tailwind.config = {
			...config,
			darkMode: ['selector', '[data-scheme="dark"]'],
			theme: { ...config.theme, extend: { ...config.theme?.extend, colors: { ...tailwindColors(), ...config.theme?.extend?.colors } } }
		};
	}
	const dark = window.matchMedia('(prefers-color-scheme: dark)');
	const read = () => setSystemTheme({ scheme: dark.matches ? 'dark' : 'light' });
	read();
	show(getTheme());
	const stop = onThemeChange(show);
	dark.addEventListener('change', read);
	return () => {
		stop();
		dark.removeEventListener('change', read);
	};
}
