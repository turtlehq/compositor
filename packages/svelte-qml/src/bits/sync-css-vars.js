/**
 * bits-ui `--bits-*` and other per-element CSS variables on renderer nodes.
 * @see docs/issues/sqml-parity-bits-styling/summary.md
 */
import { varsChanged } from '../css-vars.js';
import { scheduleLayout } from '../layout.js';

export function applyElementCssVars(element) {
	if (!element?.cssVars || !element.item) return;
	const item = element.item;
	for (const [name, value] of Object.entries(element.cssVars)) {
		if (value == null) continue;
		if (typeof item.style?.setProperty === 'function') {
			item.style.setProperty(name, String(value));
		}
	}
}

/**
 * Merge `--*` vars onto `element.cssVars` and apply to the platform item when possible.
 * @param {object} element renderer element node
 * @param {Record<string, string | number | null | undefined>} patch
 */
export function setElementCssVars(element, patch) {
	if (!element) return;
	if (!element.cssVars) element.cssVars = {};
	const changed = [];
	for (const [key, value] of Object.entries(patch)) {
		const next = value == null ? undefined : String(value);
		if (element.cssVars[key] === next) continue;
		changed.push(key);
		if (next === undefined) delete element.cssVars[key];
		else element.cssVars[key] = next;
	}
	if (!changed.length) return;
	applyElementCssVars(element);
	varsChanged(changed);
	scheduleLayout(element);
}