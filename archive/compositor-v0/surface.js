// Registers the pluggable `<surface>` element for both QML (QtWayland) and Web,
// with memoized per-viewId attachments so Svelte 5 NEVER detaches/re-attaches a
// live ShellSurfaceItem across splits, moves, or PinOverlay chassis swaps (Mount: 1).
import { hasElement, registerElement } from '../../src/registry.js';

if (!hasElement('surface')) {
	registerElement('surface', {
		qml: (parent) =>
			Qt.createQmlObject(
				'import QtQuick\nRectangle { color: "transparent"; clip: true }',
				parent,
				'turtle-comp:surface'
			),
		web: () => {
			const el = document.createElement('div');
			el.style.position = 'relative';
			el.style.width = '100%';
			el.style.height = '100%';
			el.style.overflow = 'hidden';
			return el;
		}
	});
}

let cachedHost = null;
const attachmentCache = new Map();
const mountCountMap = new Map();
const mountListeners = new Set();

function recordMount(viewId) {
	const next = (mountCountMap.get(viewId) || 0) + 1;
	mountCountMap.set(viewId, next);
	queueMicrotask(() => {
		for (const fn of mountListeners) fn(viewId, next);
	});
	return next;
}

export function getMountCount(viewId) {
	return mountCountMap.get(viewId) || 0;
}

export function onMountCountChange(fn) {
	mountListeners.add(fn);
	return () => mountListeners.delete(fn);
}

/**
 * Walk a QML Item's parent chain to find `stage.turtleSurfaceHost`.
 * Returns `null` on Web (DOM elements have no `turtleSurfaceHost`).
 */
export function discoverHostFromNode(node) {
	if (cachedHost) return cachedHost;
	let cur = node && node.item ? node.item : null;
	while (cur) {
		if (cur.turtleSurfaceHost) {
			cachedHost = cur.turtleSurfaceHost;
			return cachedHost;
		}
		cur = cur.parent || null;
	}
	return null;
}

export function getHostBridge() {
	return cachedHost;
}

/**
 * Memoized Svelte 5 attachment for `<surface>` / view hosts.
 * Because the returned function identity is stable per `viewId`, Svelte 5 runs
 * setup ONCE on first mount and cleanup ONLY when the view is truly removed —
 * guaranteeing Mount: 1 across splits, tab moves, and modal<->dock swaps.
 */
export function getSurfaceAttachment(viewId) {
	let fn = attachmentCache.get(viewId);
	if (fn) return fn;
	fn = (node) => {
		const count = recordMount(viewId);
		const host = discoverHostFromNode(node);
		if (!host || !node || !node.item) {
			return () => {
				attachmentCache.delete(viewId);
			};
		}
		const item = node.item;
		host.attachSurface(viewId, item, count);

		const syncSize = () => {
			const w = Math.round(item.width || 0);
			const h = Math.round(item.height || 0);
			if (w > 0 && h > 0) host.configureSurface(viewId, w, h);
		};

		if (item.widthChanged && typeof item.widthChanged.connect === 'function') {
			item.widthChanged.connect(syncSize);
			item.heightChanged.connect(syncSize);
		}
		syncSize();

		return () => {
			try {
				if (item.widthChanged && typeof item.widthChanged.disconnect === 'function') {
					item.widthChanged.disconnect(syncSize);
					item.heightChanged.disconnect(syncSize);
				}
			} catch {}
			host.detachSurface(viewId, item);
			attachmentCache.delete(viewId);
		};
	};
	attachmentCache.set(viewId, fn);
	return fn;
}
