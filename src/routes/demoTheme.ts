/**
 * Stage theme injection. Preset tokens apply to `:root` and `.demo-root` so portaled
 * host UI (settings, palette, workspace modals) shares the same `--hl-*` vars as the layout.
 */
import { resolveThemeSettings } from '$lib/theme/index.js';
import type { ColorScheme, ShadcnModeVars, ThemeSettings } from '$lib/theme/types.js';

const STYLE_ID = 'horizon-demo-theme';

/** Surfaces that must share preset tokens (layout root + portaled host chrome). */
const THEME_SURFACE_SELECTOR = ':root, .demo-root';
const THEME_SURFACE_LIGHT_SELECTOR = ':root.light, .demo-root.light';

let systemMedia: MediaQueryList | null = null;
let systemListener: ((event: MediaQueryListEvent) => void) | null = null;
let activeTheme: ThemeSettings | null = null;
let activeRoot: HTMLElement | null = null;

function detachSystemListener() {
	if (systemMedia && systemListener) {
		systemMedia.removeEventListener('change', systemListener);
	}
	systemMedia = null;
	systemListener = null;
}

function effectiveScheme(colorScheme: ColorScheme): 'dark' | 'light' {
	if (colorScheme === 'system' && typeof window !== 'undefined') {
		return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
	}
	return colorScheme === 'light' ? 'light' : 'dark';
}

function tokenBlock(mode: ShadcnModeVars): string {
	const lines: string[] = [];
	const set = (name: string, value: string | undefined) => {
		if (value) lines.push(`  --${name}: ${value};`);
	};

	set('bg', mode['background']);
	set('fg', mode['foreground']);
	set('panel', mode['card'] ?? mode['secondary']);
	set('frame', mode['border'] ?? mode['input']);
	set('muted', mode['muted-foreground']);
	set('accent', mode['primary']);
	set('accent-studio', mode['destructive'] ?? mode['primary']);

	lines.push('  --tab-bar-bg: color-mix(in srgb, var(--panel) 62%, black);');
	lines.push('  --hl-bg: var(--bg);');
	lines.push('  --hl-panel: var(--panel);');
	lines.push('  --hl-frame: var(--frame);');
	lines.push('  --hl-fg: var(--fg);');
	lines.push('  --hl-muted: var(--muted);');
	lines.push('  --hl-accent: var(--accent);');
	lines.push('  --hl-accent-studio: var(--accent-studio);');
	lines.push('  --hl-local-accent: var(--accent);');
	lines.push('  --hl-theme-accent: var(--accent);');
	lines.push('  --hl-active-bg: color-mix(in srgb, var(--panel) 88%, black);');
	lines.push('  --active-bg: color-mix(in srgb, var(--panel) 88%, black);');
	lines.push('  --hl-tab-bar-bg: var(--tab-bar-bg);');
	lines.push('  --hl-tab-row-bg: var(--tab-bar-bg);');
	lines.push('  --hl-background: var(--hl-bg);');
	lines.push('  --hl-foreground: var(--hl-fg);');
	lines.push('  --hl-primary: var(--hl-local-accent);');
	lines.push('  --hl-border: var(--hl-frame);');
	lines.push('  --hl-card: var(--hl-active-bg);');
	lines.push('  --hl-muted-foreground: var(--hl-muted);');
	lines.push('  --hl-ring: var(--hl-local-accent);');

	return lines.join('\n');
}

function buildThemeCss(resolved: ReturnType<typeof resolveThemeSettings>): string {
	return `${THEME_SURFACE_SELECTOR} {
${tokenBlock(resolved.dark)}
}
${THEME_SURFACE_LIGHT_SELECTOR} {
${tokenBlock(resolved.light)}
  --tab-bar-bg: color-mix(in srgb, var(--panel) 84%, black);
  --hl-tab-bar-bg: var(--tab-bar-bg);
}`;
}

function syncRootClass(root: HTMLElement, colorScheme: ColorScheme) {
	const effective = effectiveScheme(colorScheme);
	root.classList.toggle('light', effective === 'light');
	root.dataset['colorScheme'] = colorScheme;
	root.removeAttribute('data-theme');
}

function themeSurfaces(): HTMLElement[] {
	if (typeof document === 'undefined') return activeRoot ? [activeRoot] : [];
	const surfaces = [document.documentElement];
	if (activeRoot) surfaces.push(activeRoot);
	return surfaces;
}

function syncAllRootClasses(colorScheme: ColorScheme) {
	for (const surface of themeSurfaces()) syncRootClass(surface, colorScheme);
}

function attachSystemListener() {
	if (typeof window === 'undefined' || !activeTheme) return;
	detachSystemListener();
	systemMedia = window.matchMedia('(prefers-color-scheme: light)');
	systemListener = () => {
		if (activeTheme) syncAllRootClasses(activeTheme.colorScheme);
	};
	systemMedia.addEventListener('change', systemListener);
}

export function applyDemoTheme(theme: ThemeSettings, root: HTMLElement | null) {
	if (typeof document === 'undefined') return;

	activeTheme = theme;
	activeRoot = root;

	const resolved = resolveThemeSettings(theme);
	let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
	if (!style) {
		style = document.createElement('style');
		style.id = STYLE_ID;
		document.head.appendChild(style);
	}
	style.textContent = buildThemeCss(resolved);

	syncAllRootClasses(theme.colorScheme);

	if (theme.colorScheme === 'system') {
		attachSystemListener();
	} else {
		detachSystemListener();
	}
}

export function demoThemeFromSettings(settings: {
	themePresetId: string;
	colorScheme: ColorScheme;
}): ThemeSettings {
	return {
		presetId: settings.themePresetId,
		colorScheme: settings.colorScheme
	};
}

/** User overrides from Settings → Appearance (accent, etc.) on every theme surface. */
export function applyDemoChromeTokens(
	tokens: { accent: string },
	surfaces: readonly HTMLElement[]
) {
	for (const el of surfaces) {
		el.style.setProperty('--hl-local-accent', tokens.accent);
		el.style.setProperty('--hl-accent', tokens.accent);
		el.style.setProperty('--hl-ring', tokens.accent);
		el.style.setProperty('--hl-primary', tokens.accent);
	}
}
