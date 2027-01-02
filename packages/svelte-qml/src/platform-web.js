// Cross-platform runtime contract — Web DOM implementation (Phase 1B §3.2).
// Layer 2 libraries import `#platform` and never branch on QML vs Web.
import { createRuntimeApi } from './runtime-api.js';

function appOrigin() {
	const app = document.getElementById('app');
	if (!app) return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
	const r = app.getBoundingClientRect();
	return { x: r.left, y: r.top, width: r.width, height: r.height };
}

// Attachments and refs get the renderer's node, events and `activeElement` a DOM element.
const dom = (node) => (node?.type === 'element' ? node.item : node);

/** Optional deterministic virtual clock attached by headless clip recorders or tests. */
export function getVirtualClock() {
	return typeof globalThis !== 'undefined' && globalThis.__SQ_VIRTUAL_CLOCK ? globalThis.__SQ_VIRTUAL_CLOCK : null;
}

export function focus(node, opts) {
	dom(node)?.focus?.(opts);
}

/** An attachment: a press on the node leaves the focus where it is. */
export function keepFocus(node) {
	const el = dom(node);
	const stay = (event) => event.preventDefault();
	el.addEventListener('mousedown', stay);
	return () => el.removeEventListener('mousedown', stay);
}

export function blur(node) {
	dom(node)?.blur?.();
}

export function getActiveNode() {
	return document.activeElement ?? null;
}

/** Whether the focus is on a node because of a key. */
export function isFocusVisible(node) {
	return dom(node)?.matches?.(':focus-visible') ?? false;
}

export function getRect(node) {
	const el = dom(node);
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

/** How big a node is, before any scaling, such as while a panel grows. */
export function getSize(node) {
	const el = dom(node);
	return el?.offsetWidth === undefined ? getRect(node) : { width: el.offsetWidth, height: el.offsetHeight };
}

/** Unconstrained implicit width of a node (e.g., nowrap text inside a collapsed/clipped container). */
export function getIntrinsicWidth(node) {
	const el = dom(node);
	if (!el) return 0;
	return el.scrollWidth || el.getBoundingClientRect?.().width || 0;
}

/** Where a pointer event was, on the same scale as `getRect`. */
export function pointOf(ev) {
	const origin = appOrigin();
	return { x: (ev.clientX ?? 0) - origin.x, y: (ev.clientY ?? 0) - origin.y };
}

/** Calls `fn` when `node` changes size, or something moves on the page. */
export function onMoved(node, fn) {
	const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(fn) : null;
	if (sizes) sizes.observe(dom(node));
	window.addEventListener('resize', fn);
	window.addEventListener('scroll', fn, true);
	return () => {
		sizes?.disconnect();
		window.removeEventListener('resize', fn);
		window.removeEventListener('scroll', fn, true);
	};
}

export function textOf(node) {
	return dom(node)?.textContent?.trim() ?? '';
}

/** How far a node is scrolled, how far it can go, and how big the view and its content are. */
export function getScroll(node) {
	const el = dom(node);
	const viewW = el?.clientWidth ?? 0;
	const viewH = el?.clientHeight ?? 0;
	const contentW = el?.scrollWidth ?? 0;
	const contentH = el?.scrollHeight ?? 0;
	return {
		x: el?.scrollLeft ?? 0,
		y: el?.scrollTop ?? 0,
		maxX: Math.max(0, contentW - viewW),
		max: Math.max(0, contentH - viewH),
		viewW,
		viewH,
		contentW,
		contentH
	};
}

export function setScroll(node, y) {
	const el = dom(node);
	if (el) el.scrollTop = y;
}

export function setScrollX(node, x) {
	const el = dom(node);
	if (el) el.scrollLeft = x;
}

/** Calls `fn` when the wheel turns over a node that covers what it should scroll. */
export function onWheelOver(node, fn) {
	const el = dom(node);
	el.addEventListener('wheel', fn, { passive: false });
	return () => el.removeEventListener('wheel', fn);
}

/** What is selected in a text field. Both ends are the same where only the caret is. */
export function getCaret(node) {
	const el = dom(node);
	return { start: el?.selectionStart ?? 0, end: el?.selectionEnd ?? 0 };
}

export function setCaret(node, start, end = start) {
	dom(node)?.setSelectionRange?.(start, end);
}

/** Calls `fn` when the caret moves, or what is selected changes. */
export function onCaretMoved(node, fn) {
	const el = dom(node);
	const tell = () => {
		if (document.activeElement === el) fn();
	};
	document.addEventListener('selectionchange', tell);
	return () => document.removeEventListener('selectionchange', tell);
}

/** Puts a text in a field, whatever was typed. It doesn't count as input. */
export function setFieldText(node, text) {
	const el = dom(node);
	if (el && el.value !== text) el.value = text;
}

/** The space between the edge of a node and its content. */
export function getPadding(node) {
	const style = getComputedStyle(dom(node));
	const side = (name) => (parseFloat(style[`padding${name}`]) || 0) + (parseFloat(style[`border${name}Width`]) || 0);
	return { top: side('Top'), right: side('Right'), bottom: side('Bottom'), left: side('Left') };
}

export function onScroll(node, fn) {
	const el = dom(node);
	el.addEventListener('scroll', fn);
	const off = onMoved(node, fn);
	return () => {
		el.removeEventListener('scroll', fn);
		off();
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
	const around = dom(parent);
	const inner = dom(child);
	if (!around || !inner || typeof around.contains !== 'function') return false;
	return around.contains(inner);
}

export function scrollIntoView(node, opts) {
	dom(node)?.scrollIntoView?.(opts ?? { block: 'nearest', inline: 'nearest' });
}

export function onWindowKeyDown(fn, opts) {
	window.addEventListener('keydown', fn, opts);
	return () => window.removeEventListener('keydown', fn, opts);
}

export function onWindowPointerDown(fn, opts) {
	window.addEventListener('pointerdown', fn, opts);
	return () => window.removeEventListener('pointerdown', fn, opts);
}

export function onWindowBlur(fn) {
	window.addEventListener('blur', fn);
	return () => window.removeEventListener('blur', fn);
}

export function setPointerCapture(node, pointerId = 1) {
	try {
		dom(node)?.setPointerCapture?.(pointerId);
	} catch {}
}

export function releasePointerCapture(node, pointerId = 1) {
	try {
		dom(node)?.releasePointerCapture?.(pointerId);
	} catch {}
}

export function getFocusableDescendants(root) {
	const around = dom(root);
	if (typeof around?.querySelectorAll !== 'function') return [];
	return Array.from(
		around.querySelectorAll(
			'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [role="button"]:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])'
		)
	);
}

/** In a browser, relative URLs already resolve against the page. */
export function setBaseUrl() {}

export { dateFormat } from './dates/format-web.js';

export { getSystemTheme, getTheme, onThemeChange, setTheme } from './theme/theme.js';

/** Put text on the clipboard. */
export function copyText(text) {
	return navigator.clipboard.writeText(text);
}

/** Does what pressing a label for `id` does. Here a <label> does it by itself. */
export function pressLabel() {}

/** Calls `done` with whether a picture could be loaded. Returns a function that stops it. */
export function loadImage(src, done) {
	const image = new Image();
	image.onload = () => done(true);
	image.onerror = () => done(false);
	image.src = src;
	return () => {
		image.onload = image.onerror = null;
	};
}

export function openUrl(href) {
	window.open(href, '_blank', 'noopener');
}

/** The browser's Window Controls Overlay title bar, when installed as an app; otherwise null. */
export function getTitlebarOverlay() {
	const overlay = typeof navigator !== 'undefined' ? navigator.windowControlsOverlay : null;
	if (!overlay?.visible) return null;
	const rect = overlay.getTitlebarAreaRect?.();
	return rect ? { left: rect.x, height: rect.height } : null;
}

/** Native title bar actions belong to the browser. */
export function startWindowDrag() {
	return false;
}

export function toggleWindowZoom() {
	return false;
}

/** True when running under native Qt/QML; false in the browser. */
export function isNativePlatform() {
	return false;
}

/** Resolve a repo-relative asset path for the web server. */
export function resolveAsset(relPath) {
	const clean = String(relPath ?? '').replace(/^\/+/, '');
	return `/${clean}`;
}

/** Launch CLI arguments (always empty in the browser). */
export function getLaunchArgs() {
	return [];
}

const memStorage = new Map();

/** The browser has no qmltestrunner storage fallback. */
export function isQmlTestRunner() {
	return false;
}

/** Clear the in-process storage fallback. */
export function resetMemoryStorage() {
	memStorage.clear();
}

function webStore() {
	try {
		return typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null;
	} catch {
		return null;
	}
}

export function getStorageItem(key) {
	const k = String(key);
	try {
		const s = webStore();
		if (s) return s.getItem(k);
	} catch {}
	return memStorage.has(k) ? memStorage.get(k) : null;
}

export function setStorageItem(key, value) {
	const k = String(key);
	const v = String(value);
	try {
		const s = webStore();
		if (s) {
			s.setItem(k, v);
			return true;
		}
	} catch {}
	memStorage.set(k, v);
	return true;
}

export function removeStorageItem(key) {
	const k = String(key);
	try {
		const s = webStore();
		if (s) {
			s.removeItem(k);
			return true;
		}
	} catch {}
	memStorage.delete(k);
	return true;
}

export function getStorage() {
	return { getItem: getStorageItem, setItem: setStorageItem, removeItem: removeStorageItem };
}

function parseJsonSafe(text) {
	if (!text) return null;
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}

/**
 * Cross-platform HTTP request helper (Web DOM fetch implementation).
 * Never rejects on network or parse error.
 */
export async function httpRequest(opts = {}) {
	const url = String(opts.url ?? '');
	const method = String(opts.method ?? 'GET').toUpperCase();
	const headers = opts.headers && typeof opts.headers === 'object' ? opts.headers : {};
	const body = opts.body ?? null;
	const timeoutMs = Number.isFinite(opts.timeoutMs) ? opts.timeoutMs : 8000;
	const outerSignal = opts.signal && typeof opts.signal.addEventListener === 'function' ? opts.signal : null;
	if (!url) {
		return { ok: false, status: 0, text: '', json: null, error: 'Missing request URL' };
	}
	if (outerSignal && outerSignal.aborted) {
		return { ok: false, status: 0, text: '', json: null, error: 'Request aborted' };
	}
	if (typeof fetch !== 'function') {
		return { ok: false, status: 0, text: '', json: null, error: 'No HTTP transport available' };
	}

	const controller = typeof AbortController === 'function' && (timeoutMs > 0 || outerSignal) ? new AbortController() : null;
	const timer = controller && timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
	let detachAbort = null;
	let signal = controller ? controller.signal : outerSignal || undefined;
	if (outerSignal && controller) {
		if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function') {
			signal = AbortSignal.any([controller.signal, outerSignal]);
		} else if (timeoutMs > 0) {
			const onAbort = () => controller.abort();
			outerSignal.addEventListener('abort', onAbort, { once: true });
			detachAbort = () => outerSignal.removeEventListener('abort', onAbort);
		} else {
			signal = outerSignal;
		}
	}
	try {
		const res = await fetch(url, {
			method,
			headers,
			body: method === 'GET' || method === 'HEAD' || body === null ? undefined : body,
			signal
		});
		const text = await res.text();
		return {
			ok: res.ok,
			status: res.status,
			text,
			json: parseJsonSafe(text)
		};
	} catch (err) {
		return {
			ok: false,
			status: 0,
			text: '',
			json: null,
			error: outerSignal && outerSignal.aborted ? 'Request aborted' : err instanceof Error ? err.message : String(err)
		};
	} finally {
		if (timer !== null) clearTimeout(timer);
		if (detachAbort) detachAbort();
	}
}

// ---------------------------------------------------------------------------
// Local runtime seam (TRL-482): the browser companion tier has no embedded
// runtime, OS keychain, native notifications or process supervision. Every
// capability reports absent so callers share one contract with Qt.

const webRuntime = createRuntimeApi(null, { absentPlatform: 'web' });

export function getRuntimeCapabilities() {
	return webRuntime.getCapabilities();
}

export function getRuntimePaths(overrides = {}) {
	return webRuntime.resolvePaths(overrides);
}

export function ensureRuntimeDir(path, mode = 448) {
	return webRuntime.ensureDir(path, mode);
}

export function runtimeFileExists(path) {
	return webRuntime.fileExists(path);
}

export function readRuntimeFile(path) {
	return webRuntime.readFile(path);
}

export function writeRuntimeFile(path, data, mode = 384) {
	return webRuntime.writeFile(path, data, mode);
}

export function removeRuntimeFile(path) {
	return webRuntime.removeFile(path);
}

export function getRuntimeFileMode(path) {
	return webRuntime.fileMode(path);
}

export function getKeychainBackend() {
	return webRuntime.keychainBackend();
}

export function keychainRead(service, name) {
	return webRuntime.keychainRead(service, name);
}

export function keychainWrite(service, name, value) {
	return webRuntime.keychainWrite(service, name, value);
}

export function keychainRemove(service, name) {
	return webRuntime.keychainRemove(service, name);
}

export function notificationsAvailable() {
	return webRuntime.notificationsAvailable();
}

export function notify(title, body, options = {}) {
	return webRuntime.notify(title, body, options);
}

export function generateToken(bytes = 32) {
	return webRuntime.generateToken(bytes);
}

export function getRuntimeEnv(name) {
	return webRuntime.env(name);
}

export function spawnService(name, config) {
	return webRuntime.spawnService(name, config);
}

export function stopService(name) {
	return webRuntime.stopService(name);
}

export function restartService(name) {
	return webRuntime.restartService(name);
}

export function getServiceState(name) {
	return webRuntime.serviceState(name);
}

export function listServices() {
	return webRuntime.services();
}

export function getServiceLogs(name) {
	return webRuntime.serviceLogs(name);
}

export function stopAllServices() {
	webRuntime.stopAllServices();
}

export function subscribeRuntimeServices(handlers = {}) {
	return webRuntime.subscribe(handlers);
}
