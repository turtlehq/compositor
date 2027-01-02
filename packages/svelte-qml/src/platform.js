// Cross-platform runtime contract — QML implementation (Phase 1B §3.2).
// Layer 2 libraries import `#platform` and never branch on QML vs Web.
import {
	dispatchEvent,
	getActiveNode as _getActiveNode,
	getEventStage,
	mapPointToStage,
	onWindowKeyDown,
	onWindowPointerDown,
	releasePointerCapture,
	setActiveNode,
	setPointerCapture
} from './events.js';
import { giveFocus } from './glass.js';
import { keyWasLast } from './keys.js';
import { getViewportSize, onLayoutFlush, onViewportResize, paddings } from './layout.js';
import { getVirtualClock as _getVirtualClock, holder } from './qt.js';
import { collectSubtreeText, elementById } from './a11y.js';
import { opens } from './runs.js';
import { createRuntimeApi, RUNTIME_DIR_MODE, RUNTIME_FILE_MODE } from './runtime-api.js';

export { onViewportResize, onWindowKeyDown, onWindowPointerDown, setPointerCapture, releasePointerCapture };

const WINDOW_BLUR_PROBE = `import QtQuick
import QtQuick.Window
Item {
	visible: false
	signal blurred()
	Connections {
		target: Window.window
		function onActiveChanged() {
			if (Window.window && !Window.window.active) blurred()
		}
	}
}`;

/** Optional deterministic virtual clock attached by headless clip recorders or tests. */
export function getVirtualClock() {
	return _getVirtualClock();
}

/** Calls `fn` when the application window loses focus. */
export function onWindowBlur(fn) {
	const stage = getEventStage();
	if (!stage || typeof Qt === 'undefined' || typeof Qt.createQmlObject !== 'function') return () => {};
	let probe;
	try {
		probe = Qt.createQmlObject(WINDOW_BLUR_PROBE, stage, 'svelte-qml:window-blur');
	} catch {
		return () => {};
	}
	const handler = () => fn();
	probe.blurred.connect(handler);
	return () => {
		try {
			probe.blurred.disconnect(handler);
		} catch {}
		probe.destroy();
	};
}

export function focus(node) {
	if (!node) return;
	const target = node.textInput ?? node.item;
	if (!target) return;
	if (typeof target.forceActiveFocus === 'function') {
		giveFocus(target);
	} else if ('focus' in target) {
		target.focus = true;
	}
	setActiveNode(node);
}

/** An attachment: a press on the node leaves the focus where it is, as every press does in Qt. */
export function keepFocus() {}

export function blur(node) {
	if (!node) return;
	const target = node.textInput ?? node.item;
	if (target && 'focus' in target) target.focus = false;
	if (_getActiveNode() === node) setActiveNode(null);
}

export function getActiveNode() {
	return _getActiveNode();
}

/** Whether the focus is on a node because of a key, as `:focus-visible` says in browsers. */
export function isFocusVisible() {
	return keyWasLast();
}

export function getRect(node) {
	const item = node?.item;
	if (!item) return { x: 0, y: 0, width: 0, height: 0 };
	const { clientX, clientY } = mapPointToStage(item, 0, 0);
	return {
		x: clientX,
		y: clientY,
		width: item.width || 0,
		height: item.height || 0
	};
}

/** How big a node is, before any scaling, such as while a panel grows. */
export function getSize(node) {
	return { width: node?.item?.width || 0, height: node?.item?.height || 0 };
}

/** Unconstrained implicit width of a node (e.g., laid-out single-line text inside a clipped tab). */
export function getIntrinsicWidth(node) {
	const item = node?.item;
	if (!item) return 0;
	return item.implicitWidth || item.width || 0;
}

/** Where a pointer event was, on the same scale as `getRect`. */
export function pointOf(ev) {
	return { x: ev.clientX ?? 0, y: ev.clientY ?? 0 };
}

/** Calls `fn` when `node` changes size, or something moves on the page. */
export function onMoved(node, fn) {
	return onLayoutFlush(fn);
}

export function textOf(node) {
	return collectSubtreeText(node);
}

/** How far a node is scrolled, how far it can go, and how big the view and its content are. */
export function getScroll(node) {
	const view = node?.scrollView;
	const viewW = view?.width || 0;
	const viewH = view?.height || 0;
	const contentW = view?.contentWidth || 0;
	const contentH = view?.contentHeight || 0;
	return {
		x: view?.contentX || 0,
		y: view?.contentY || 0,
		maxX: Math.max(0, contentW - viewW),
		max: Math.max(0, contentH - viewH),
		viewW,
		viewH,
		contentW,
		contentH
	};
}

export function setScroll(node, y) {
	if (node?.scrollView) node.scrollView.contentY = Math.max(0, Math.min(getScroll(node).max, y));
}

export function setScrollX(node, x) {
	if (node?.scrollView) node.scrollView.contentX = Math.max(0, Math.min(getScroll(node).maxX, x));
}

export function onScroll(node, fn) {
	const view = node?.scrollView;
	view?.contentYChanged?.connect(fn);
	view?.contentXChanged?.connect(fn);
	const off = onLayoutFlush(fn);
	return () => {
		// The view can be gone before this.
		try {
			view?.contentYChanged?.disconnect(fn);
			view?.contentXChanged?.disconnect(fn);
		} catch {}
		off();
	};
}

/** Calls `fn` when the wheel turns over a node, on QML and the web alike. */
export function onWheelOver(node, fn) {
	const item = node?.item;
	if (!item || typeof Qt === 'undefined' || typeof Qt.createQmlObject !== 'function') {
		return () => {};
	}
	let handler;
	try {
		handler = Qt.createQmlObject(
			`import QtQuick
			WheelHandler {
				acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad
				acceptedModifiers: Qt.KeyboardModifierMask
				signal turned(real px, real py, real ax, real ay, int mods)
				onWheel: (event) => {
					turned(event.pixelDelta.x, event.pixelDelta.y, event.angleDelta.x, event.angleDelta.y, event.modifiers)
				}
			}`,
			item,
			'svelte-qml:wheel'
		);
	} catch {
		return () => {};
	}
	const onTurned = (px, py, ax, ay, mods) => {
		// Trackpads report pixelDelta; a notched mouse wheel reports angleDelta
		// (120 per notch). Normalize both to CSS-like pixel deltas.
		let deltaX = px;
		let deltaY = py;
		if (Math.abs(deltaX) < 0.01 && Math.abs(deltaY) < 0.01) {
			deltaX = ax / 2;
			deltaY = ay / 2;
		}
		const event = {
			type: 'wheel',
			target: node,
			currentTarget: node,
			deltaX,
			deltaY,
			deltaMode: 0,
			shiftKey: (mods & 0x02000000) !== 0,
			ctrlKey: (mods & 0x04000000) !== 0,
			altKey: (mods & 0x08000000) !== 0,
			metaKey: (mods & 0x10000000) !== 0,
			defaultPrevented: false,
			preventDefault() {
				this.defaultPrevented = true;
			},
			stopPropagation() {}
		};
		fn(event);
	};
	handler.turned.connect(onTurned);
	return () => {
		try {
			handler.turned.disconnect(onTurned);
		} catch {}
		try {
			handler.destroy();
		} catch {}
	};
}

/** What is selected in a text field. Both ends are the same where only the caret is. */
export function getCaret(node) {
	const input = node?.textInput;
	// With nothing selected, Qt still gives the ends of what was selected last.
	if (!input?.selectedText) return { start: input?.cursorPosition ?? 0, end: input?.cursorPosition ?? 0 };
	return { start: input.selectionStart, end: input.selectionEnd };
}

export function setCaret(node, start, end = start) {
	const input = node?.textInput;
	if (!input) return;
	if (start === end) {
		input.deselect();
		input.cursorPosition = start;
	} else input.select(start, end);
}

/** Calls `fn` when the caret moves, or what is selected changes. */
export function onCaretMoved(node, fn) {
	const input = node?.textInput;
	const signals = [input?.cursorPositionChanged, input?.selectedTextChanged];
	for (const signal of signals) signal?.connect(fn);
	return () => {
		// The field can be gone before this.
		try {
			for (const signal of signals) signal?.disconnect(fn);
		} catch {}
	};
}

/** Puts a text in a field, whatever was typed. It doesn't count as input. */
export function setFieldText(node, text) {
	if (node?.textInput && node.textInput.text !== text) node.textInput.text = text;
}

/** The space between the edge of a node and its content. */
export function getPadding(node) {
	return paddings(node);
}

export function getViewport() {
	const stage = getEventStage();
	if (stage && stage.width > 0) {
		return { width: stage.width, height: stage.height || 0 };
	}
	return getViewportSize();
}

export function contains(parent, child) {
	if (!parent || !child) return false;
	let cur = child;
	while (cur) {
		if (cur === parent) return true;
		cur = cur.parent;
	}
	return false;
}

export function scrollIntoView(node) {
	if (!node?.item) return;
	// Find nearest ancestor with a scrollView (Flickable)
	let anc = node.parent;
	while (anc && !anc.scrollView) anc = anc.parent;
	if (!anc?.scrollView) return;

	const fl = anc.scrollView;
	const item = node.item;
	const viewH = fl.height || anc.item?.height || 0;
	const viewW = fl.width || anc.item?.width || 0;

	// Map to Flickable content coordinates so nested items scroll correctly.
	let top;
	let left;
	if (typeof item.mapToItem === 'function') {
		const p = item.mapToItem(fl.contentItem, 0, 0);
		top = p.y;
		left = p.x;
	} else {
		top = item.y;
		left = item.x;
	}
	const bottom = top + (item.height || 0);
	const right = left + (item.width || 0);

	if (viewH > 0) {
		const curY = fl.contentY || 0;
		const maxY = Math.max(0, (fl.contentHeight || 0) - viewH);
		if (top < curY) fl.contentY = Math.max(0, top);
		else if (bottom > curY + viewH) fl.contentY = Math.min(maxY, bottom - viewH);
	}
	if (viewW > 0) {
		const curX = fl.contentX || 0;
		const maxX = Math.max(0, (fl.contentWidth || 0) - viewW);
		if (left < curX) fl.contentX = Math.max(0, left);
		else if (right > curX + viewW) fl.contentX = Math.min(maxX, right - viewW);
	}
}

export function getFocusableDescendants(root) {
	const out = [];
	const walk = (node) => {
		if (!node) return;
		for (const child of node.children ?? []) {
			if (child.type !== 'element') continue;
			if (child.disabled || child.item?.visible === false) continue;
			const ti = child.attributes?.tabindex;
			const tiNum = ti !== undefined && ti !== null ? Number(ti) : null;
			const role = child.attributes?.role;
			const isFocusable =
				child.name === 'input' ||
				child.name === 'textarea' ||
				child.name === 'button' ||
				role === 'button' ||
				(tiNum !== null && Number.isFinite(tiNum) && tiNum >= 0);
			if (isFocusable && (tiNum === null ? true : tiNum >= 0)) out.push(child);
			walk(child);
		}
	};
	walk(root);
	return out;
}

/** Where relative fetch URLs point. Call it once, when the app starts. */
export { setBaseUrl } from './net/url.js';

/** How a language writes dates: src/dates. */
export { dateFormat } from './dates/format-qt.js';

export { getSystemTheme, getTheme, onThemeChange, setTheme } from './theme/theme.js';

export { getTitlebarOverlay, startWindowDrag, toggleWindowZoom } from './titlebar.js';

/** Put text on the clipboard. */
export function copyText(text) {
	// Not a TextEdit: that copies HTML too, and Qt on Android then pastes nothing.
	const field = Qt.createQmlObject('import QtQuick\nTextInput { visible: false }', holder(), 'svelte-qml:clipboard');
	field.text = text;
	field.selectAll();
	field.copy();
	field.destroy();
}

/** Does what pressing a label for `id` does: focuses a field, clicks anything else. */
export function pressLabel(id) {
	const target = elementById(id);
	if (!target || target.disabled) return;
	focus(target);
	if (!target.textInput) dispatchEvent(target, 'click', { button: 0, buttons: 0 });
}

/** Calls `done` with whether a picture could be loaded. Returns a function that stops it. */
export function loadImage(src, done) {
	const image = Qt.createQmlObject('import QtQuick\nImage { visible: false; asynchronous: true }', holder(), 'svelte-qml:image');
	let over = false;
	const stop = () => {
		if (over) return;
		over = true;
		image.destroy();
	};
	const check = () => {
		const { status } = image; // 1 is Ready, 3 is Error
		if (over || (status !== 1 && status !== 3)) return;
		stop();
		done(status === 1);
	};
	image.statusChanged.connect(check);
	image.source = src;
	check();
	return stop;
}

/** Opens a web page or an email in the app the system has for it. */
export function openUrl(href) {
	if (opens(href)) Qt.openUrlExternally(href);
}

/** True when running under native Qt/QML; false in the browser. */
export function isNativePlatform() {
	return typeof Qt !== 'undefined' && typeof Qt.createQmlObject === 'function';
}

/** Resolve a repo-relative asset path (e.g. `apps/compositor/assets/solid-black.png`) for Qt QML. */
export function resolveAsset(relPath) {
	const clean = String(relPath ?? '').replace(/^\/+/, '');
	if (typeof Qt !== 'undefined' && typeof Qt.resolvedUrl === 'function') {
		return Qt.resolvedUrl(`../../${clean}`);
	}
	return `/${clean}`;
}

/** Launch CLI arguments passed to the native host (empty array outside Qt). */
export function getLaunchArgs() {
	if (typeof Qt !== 'undefined' && Qt.application?.arguments) {
		return [...Qt.application.arguments];
	}
	return [];
}

const memStorage = new Map();
const REMOVED = '__TURTLE_REMOVED__';
let qtSettingsObj;

/** True under qmltestrunner, where storage falls back to the in-process map. */
export function isQmlTestRunner() {
	return getLaunchArgs().some((a) => String(a).includes('qmltestrunner'));
}

/**
 * Clear the in-process storage fallback. QML tests mount App once per TestCase
 * function in the same JS engine; without this, one test's saved snapshot seeds
 * the next mount.
 */
export function resetMemoryStorage() {
	memStorage.clear();
}

function qtSettings() {
	if (qtSettingsObj !== undefined) return qtSettingsObj;
	if (!isNativePlatform()) return (qtSettingsObj = null);
	const args = getLaunchArgs();
	if (isQmlTestRunner() || args.includes('--no-persist')) {
		return (qtSettingsObj = null);
	}
	try {
		const pathObj = Qt.createQmlObject(
			'import QtQuick\nimport QtCore\nQtObject { readonly property url dir: StandardPaths.writableLocation(StandardPaths.GenericStateLocation) }',
			holder(),
			'svelte-qml:storage-dir'
		);
		const dir = String(pathObj.dir || '').replace(/^file:\/\//, '').replace(/\/+$/, '');
		pathObj.destroy();
		if (!dir) return (qtSettingsObj = null);
		const loc = `${dir}/turtle-ui/state.ini`;
		qtSettingsObj = Qt.createQmlObject(
			`import QtCore\nSettings { location: ${JSON.stringify(loc)}; category: "kv" }`,
			holder(),
			'svelte-qml:storage'
		);
		return qtSettingsObj;
	} catch {
		return (qtSettingsObj = null);
	}
}

export function getStorageItem(key) {
	const k = String(key);
	const s = qtSettings();
	if (s) {
		try {
			const v = s.value(k, null);
			if (v === null || v === undefined || v === REMOVED) return null;
			return String(v);
		} catch {
			return memStorage.has(k) ? memStorage.get(k) : null;
		}
	}
	return memStorage.has(k) ? memStorage.get(k) : null;
}

export function setStorageItem(key, value) {
	const k = String(key);
	const v = String(value);
	const s = qtSettings();
	if (s) {
		try {
			s.setValue(k, v);
			s.sync();
			return true;
		} catch {
			memStorage.set(k, v);
			return true;
		}
	}
	memStorage.set(k, v);
	return true;
}

export function removeStorageItem(key) {
	const k = String(key);
	const s = qtSettings();
	if (s) {
		try {
			s.setValue(k, REMOVED);
			s.sync();
			return true;
		} catch {
			memStorage.delete(k);
			return true;
		}
	}
	memStorage.delete(k);
	return true;
}

export function getStorage() {
	return {
		getItem: getStorageItem,
		setItem: setStorageItem,
		removeItem: removeStorageItem
	};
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
 * Cross-platform HTTP request helper (XMLHttpRequest on Qt QML, fetch fallback).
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

	if (typeof XMLHttpRequest === 'function') {
		return new Promise((resolve) => {
			let settled = false;
			let timer = null;
			let abortHandler = null;
			const xhr = new XMLHttpRequest();
			const finish = (result) => {
				if (settled) return;
				settled = true;
				if (timer !== null) {
					clearTimeout(timer);
					timer = null;
				}
				if (abortHandler && outerSignal) outerSignal.removeEventListener('abort', abortHandler);
				resolve(result);
			};
			if (outerSignal) {
				abortHandler = () => {
					try {
						xhr.abort();
					} catch {}
					finish({ ok: false, status: 0, text: '', json: null, error: 'Request aborted' });
				};
				outerSignal.addEventListener('abort', abortHandler, { once: true });
			}
			xhr.onreadystatechange = () => {
				if (xhr.readyState !== 4) return;
				const status = Number(xhr.status) || 0;
				const text = typeof xhr.responseText === 'string' ? xhr.responseText : '';
				if (status === 0) {
					finish({ ok: false, status: 0, text, json: null, error: 'Network request failed' });
					return;
				}
				finish({
					ok: status >= 200 && status < 300,
					status,
					text,
					json: parseJsonSafe(text)
				});
			};
			xhr.onerror = () => {
				finish({ ok: false, status: 0, text: '', json: null, error: 'Network request failed' });
			};
			xhr.ontimeout = () => {
				finish({ ok: false, status: 0, text: '', json: null, error: `Request timed out after ${timeoutMs}ms` });
			};
			try {
				xhr.open(method, url, true);
				if (timeoutMs > 0) {
					try {
						xhr.timeout = timeoutMs;
					} catch {}
					timer = setTimeout(() => {
						try {
							xhr.abort();
						} catch {}
						finish({ ok: false, status: 0, text: '', json: null, error: `Request timed out after ${timeoutMs}ms` });
					}, timeoutMs + 50);
				}
				const keys = Object.keys(headers);
				for (let i = 0; i < keys.length; i++) {
					const k = keys[i];
					if (headers[k] !== undefined && headers[k] !== null) {
						xhr.setRequestHeader(k, String(headers[k]));
					}
				}
				xhr.send(body === null ? undefined : body);
			} catch (err) {
				finish({
					ok: false,
					status: 0,
					text: '',
					json: null,
					error: err instanceof Error ? err.message : String(err)
				});
			}
		});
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
// Local runtime seam (TRL-482): native `SvelteQml.Runtime` on Qt, absent on web.
// The bridge is created lazily on first use so headless/Node imports stay inert.

let runtimeBridge;
let runtimeApi = null;

function runtimeObject() {
	if (runtimeApi) return runtimeApi;
	if (!isNativePlatform()) {
		runtimeApi = createRuntimeApi(null);
		return runtimeApi;
	}
	try {
		if (runtimeBridge === undefined) {
			runtimeBridge = Qt.createQmlObject(
				'import SvelteQml.Runtime\nRuntime {}',
				holder(),
				'svelte-qml:runtime'
			);
		}
	} catch {
		runtimeBridge = null;
	}
	runtimeApi = createRuntimeApi(runtimeBridge || null, { absentPlatform: 'native' });
	return runtimeApi;
}

/** What the local runtime seam can do on this target (native Qt vs absent web). */
export function getRuntimeCapabilities() {
	return runtimeObject().getCapabilities();
}

/** Per-OS portable paths, with optional env-name overrides (TODAY_*, TRELLIS_HUB_DIR, XDG_*, TURTLE_*). */
export function getRuntimePaths(overrides = {}) {
	return runtimeObject().resolvePaths(overrides);
}

/** Create a directory (default 0700) for runtime state/config. */
export function ensureRuntimeDir(path, mode = RUNTIME_DIR_MODE) {
	return runtimeObject().ensureDir(path, mode);
}

export function runtimeFileExists(path) {
	return runtimeObject().fileExists(path);
}

export function readRuntimeFile(path) {
	return runtimeObject().readFile(path);
}

/** Write a file atomically (default owner-only 0600). */
export function writeRuntimeFile(path, data, mode = RUNTIME_FILE_MODE) {
	return runtimeObject().writeFile(path, data, mode);
}

export function removeRuntimeFile(path) {
	return runtimeObject().removeFile(path);
}

/** Octal permission string (e.g. "600") or "" when absent/non-Unix. */
export function getRuntimeFileMode(path) {
	return runtimeObject().fileMode(path);
}

/** Backend actually in use: libsecret | macos-keychain | windows-credential-manager | file, or none on web. */
export function getKeychainBackend() {
	return runtimeObject().keychainBackend();
}

export function keychainRead(service, name) {
	return runtimeObject().keychainRead(service, name);
}

export function keychainWrite(service, name, value) {
	return runtimeObject().keychainWrite(service, name, value);
}

export function keychainRemove(service, name) {
	return runtimeObject().keychainRemove(service, name);
}

export function notificationsAvailable() {
	return runtimeObject().notificationsAvailable();
}

export function notify(title, body, options = {}) {
	return runtimeObject().notify(title, body, options);
}

/** Random URL-safe token (default 32 bytes = 43 chars). */
export function generateToken(bytes = 32) {
	return runtimeObject().generateToken(bytes);
}

/** Read an environment variable from the native runtime process ("" when unset/absent). */
export function getRuntimeEnv(name) {
	return runtimeObject().env(name);
}

export function spawnService(name, config) {
	return runtimeObject().spawnService(name, config);
}

export function stopService(name) {
	return runtimeObject().stopService(name);
}

export function restartService(name) {
	return runtimeObject().restartService(name);
}

export function getServiceState(name) {
	return runtimeObject().serviceState(name);
}

export function listServices() {
	return runtimeObject().services();
}

export function getServiceLogs(name) {
	return runtimeObject().serviceLogs(name);
}

export function stopAllServices() {
	runtimeObject().stopAllServices();
}

/** Subscribe to service state/health/log signals; returns an unsubscribe function. */
export function subscribeRuntimeServices(handlers = {}) {
	return runtimeObject().subscribe(handlers);
}
