// Cross-platform runtime contract — Web DOM implementation (Phase 1B §3.2).
// Layer 2 libraries import `#platform` and never branch on QML vs Web.

function appOrigin() {
	const app = document.getElementById('app');
	if (!app) return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
	const r = app.getBoundingClientRect();
	return { x: r.left, y: r.top, width: r.width, height: r.height };
}

export function focus(node, opts) {
	node?.focus?.(opts);
}

export function blur(node) {
	node?.blur?.();
}

export function getActiveNode() {
	return document.activeElement ?? null;
}

export function getRect(node) {
	const el = node?.item ?? node;
	if (!el || typeof el.getBoundingClientRect !== 'function') {
		return { x: 0, y: 0, width: 0, height: 0 };
	}
	const r = el.getBoundingClientRect();
	const origin = appOrigin();
	return {
		x: r.left - origin.x,
		y: r.top - origin.y,
		width: r.width,
		height: r.height
	};
}

export function getViewport() {
	const origin = appOrigin();
	return { width: origin.width, height: origin.height };
}

/** Calls `fn` when the app's area changes size. Returns a function that stops it. */
export function onViewportResize(fn) {
	const listener = () => fn(getViewport().width);
	window.addEventListener('resize', listener);
	return () => window.removeEventListener('resize', listener);
}

export function contains(parent, child) {
	if (!parent || !child || typeof parent.contains !== 'function') return false;
	return parent.contains(child);
}

export function scrollIntoView(node, opts) {
	node?.scrollIntoView?.(opts ?? { block: 'nearest', inline: 'nearest' });
}

export function onWindowKeyDown(fn, opts) {
	window.addEventListener('keydown', fn, opts);
	return () => window.removeEventListener('keydown', fn, opts);
}

export function onWindowPointerDown(fn, opts) {
	window.addEventListener('pointerdown', fn, opts);
	return () => window.removeEventListener('pointerdown', fn, opts);
}

export function setPointerCapture(node, pointerId = 1) {
	try {
		node?.setPointerCapture?.(pointerId);
	} catch {}
}

export function releasePointerCapture(node, pointerId = 1) {
	try {
		node?.releasePointerCapture?.(pointerId);
	} catch {}
}

export function getFocusableDescendants(root) {
	if (!root || typeof root.querySelectorAll !== 'function') return [];
	return Array.from(
		root.querySelectorAll(
			'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [role="button"]:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])'
		)
	);
}

/** In a browser, relative URLs already resolve against the page. */
export function setBaseUrl() {}

export { getTheme, onThemeChange, setTheme } from './theme/theme.js';

/** Put text on the clipboard. */
export function copyText(text) {
	return navigator.clipboard.writeText(text);
}
