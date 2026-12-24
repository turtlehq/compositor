// CSS custom property (--*) inheritance & reactive live theme switching (Phase 2 §4).

// Canonical TurtleOS / turtle-comp defaults (Phase 2 §4.3).
export const TURTLE_THEME_DEFAULTS = {
	'--color-foreground': '#f4f4f5',
	'--color-muted-foreground': '#a1a1aa',
	'--color-primary': '#3b82f6',
	'--color-accent': '#38bdf8',
	'--color-surface': '#18181b',
	'--color-border-active': '#3b82f6',
	'--color-border-inactive': '#27272a',
	'--alpha-selection': '0.14',
	'--alpha-hover': '0.08',
	'--alpha-tab-row': '0.04',
	'--alpha-drop-target': '0.14',
	'--radius-window': '12px',
	'--border-window': '1px',
	'--space-control': '32px'
};

let themeTokens = { ...TURTLE_THEME_DEFAULTS };
const varSubscribers = new Map(); // element -> { keys: Set<string>, flush: () => void }
const dirtyKeys = new Set();
let flushScheduled = false;

export function getThemeTokens() {
	return { ...themeTokens };
}

export function resetThemeTokens() {
	themeTokens = { ...TURTLE_THEME_DEFAULTS };
	varSubscribers.clear();
	dirtyKeys.clear();
	flushScheduled = false;
}

/**
 * Resolve a single `--token` walking node -> parent -> ... -> root -> themeTokens.
 */
export function resolveVar(node, name, fallback = undefined) {
	let cur = node;
	while (cur) {
		if (cur.cssVars && name in cur.cssVars && cur.cssVars[name] !== undefined) {
			const v = cur.cssVars[name];
			return typeof v === 'string' && v.includes('var(')
				? resolveCssValue(cur.parent, v)
				: v;
		}
		cur = cur.parent;
	}
	if (name in themeTokens) return themeTokens[name];
	return fallback;
}

/**
 * Substitute all `var(--name)` and `var(--name, fallback)` expressions in a CSS value.
 * Optionally populates `usedKeys` with every referenced `--*` variable name.
 */
export function resolveCssValue(node, raw, usedKeys = null) {
	if (typeof raw !== 'string' || !raw.includes('var(')) return raw;
	let out = raw;
	// Handle nested fallbacks iteratively (innermost var(...) first)
	const re = /var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^()]+?))?\s*\)/g;
	for (let pass = 0; pass < 6 && out.includes('var('); pass++) {
		const next = out.replace(re, (_, name, fb) => {
			if (usedKeys) usedKeys.add(name);
			const val = resolveVar(node, name, fb !== undefined ? fb.trim() : '');
			return val ?? '';
		});
		if (next === out) break;
		out = next;
	}
	return out;
}

export function registerVarSubscriber(element, keys, flushFn) {
	if (!keys || keys.size === 0) {
		varSubscribers.delete(element);
		return;
	}
	varSubscribers.set(element, { keys: new Set(keys), flush: flushFn });
}

export function unregisterVarSubscriber(element) {
	varSubscribers.delete(element);
}

function flushDirtyVars() {
	flushScheduled = false;
	const changed = new Set(dirtyKeys);
	dirtyKeys.clear();
	if (changed.size === 0) return;

	for (const { keys, flush } of [...varSubscribers.values()]) {
		for (const k of changed) {
			if (keys.has(k)) {
				flush();
				break;
			}
		}
	}
}

/**
 * Update root theme tokens and schedule one coalesced microtask flush
 * for all subscribed elements referencing any changed variable.
 */
export function setThemeTokens(patch) {
	let anyChanged = false;
	for (const [k, v] of Object.entries(patch)) {
		const key = k.startsWith('--') ? k : `--${k}`;
		if (themeTokens[key] !== v) {
			themeTokens[key] = v;
			dirtyKeys.add(key);
			anyChanged = true;
		}
	}
	if (anyChanged && !flushScheduled) {
		flushScheduled = true;
		queueMicrotask(flushDirtyVars);
	}
}
