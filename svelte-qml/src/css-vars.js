// CSS custom property (--*) inheritance & reactive live theme switching (Phase 2 §4).

import { buildColors, toVars } from './theme/colors.js';

// The colors change with the theme; see theme/theme.js.
export const TURTLE_THEME_DEFAULTS = {
	...toVars(buildColors('dark')),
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

export function getThemeToken(name) {
	return themeTokens[name];
}

export function resetThemeTokens() {
	const previous = Object.keys(themeTokens);
	themeTokens = { ...TURTLE_THEME_DEFAULTS };
	varSubscribers.clear();
	dirtyKeys.clear();
	flushScheduled = false;
	if (typeof document !== 'undefined' && document.documentElement?.style) {
		for (const key of previous) if (!(key in themeTokens)) document.documentElement.style.removeProperty(key);
		syncDomTokens();
	}
}

// Web renderers emit raw Tailwind classes containing `var(--token)`, so the
// token store has to reach the page as CSS custom properties too. QML resolves
// the same tokens through `resolveVar` instead.
function syncDomTokens() {
	if (typeof document === 'undefined' || !document.documentElement?.style) return;
	const style = document.documentElement.style;
	for (const [key, value] of Object.entries(themeTokens)) {
		if (value === undefined || value === null) style.removeProperty(key);
		else style.setProperty(key, String(value));
	}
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
	const changed = [];
	for (const [k, v] of Object.entries(patch)) {
		const key = k.startsWith('--') ? k : `--${k}`;
		if (themeTokens[key] !== v) {
			themeTokens[key] = v;
			changed.push(key);
		}
	}
	syncDomTokens();
	varsChanged(changed);
}

/** Have the elements that use these variables in a class look again. */
export function varsChanged(keys) {
	for (const key of keys) dirtyKeys.add(key);
	if (dirtyKeys.size > 0 && !flushScheduled) {
		flushScheduled = true;
		queueMicrotask(flushDirtyVars);
	}
}
