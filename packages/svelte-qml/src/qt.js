// Browser globals Svelte's client runtime expects, built on QML. The QML
// global object is read-only, so these are not installed as globals: the
// build injects them in place of free references (see build.mjs).
let parking = null;

// An invisible item that holds every item not currently in the scene, and
// parents the Timers below.
export function holder() {
	if (!parking) throw new Error('svelte-qml: call start() before rendering');
	return parking;
}

export function setHolder(item) {
	parking = item;
}

/** Optional deterministic virtual clock injected by clip recorders / test harnesses via `parking._sqClock`. */
export function getVirtualClock() {
	return parking && parking._sqClock ? parking._sqClock : null;
}

// V4 has no globalThis. Svelte only probes it for browser objects (document,
// window) and keeps a little bookkeeping on it, so an empty object will do.
const globals = {};
export { globals as globalThis };

// Qt runs each promise callback as an event of its own, and may draw a frame or handle a press
// between two of them. New elements were then seen, and pressed, where they are before layout.
// So these run together, with the ones they queue, as in a browser.
const MAX_MICROTASK_DRAIN = 500;
let queued = [];

function recordRuntimeError(message) {
	if (!parking) return;
	try {
		if ('_sqErrors' in parking) parking._sqErrors = (parking._sqErrors || 0) + 1;
		if ('_sqErrorMessages' in parking) {
			const list = Array.isArray(parking._sqErrorMessages) ? parking._sqErrorMessages.slice() : [];
			if (list.length < 20) list.push(message);
			parking._sqErrorMessages = list;
		}
	} catch {}
}

function runQueued() {
	for (let i = 0; i < queued.length; i++) {
		if (i >= MAX_MICROTASK_DRAIN) {
			const msg = `svelte-qml: microtask drain limit exceeded (${MAX_MICROTASK_DRAIN} tasks in one flush) — likely a layout/state feedback loop`;
			console.error(msg);
			recordRuntimeError(msg);
			break;
		}
		try {
			queued[i]();
		} catch (error) {
			// Qt drops an error thrown in a promise, and Svelte renders in one: without
			// this, a component that fails to mount just doesn't appear.
			const msg = `svelte-qml: ${error?.stack ? `${error}\n${error.stack}` : error}`;
			console.error(msg);
			recordRuntimeError(msg);
		}
	}
	queued = [];
}

export function queueMicrotask(fn) {
	if (queued.push(fn) === 1) Promise.resolve().then(runQueued);
}

let nextId = 1;
const timers = new Map();

function timer(fn, ms, repeat, args) {
	const id = nextId++;
	const t = Qt.createQmlObject('import QtQuick\nTimer {}', holder(), 'svelte-qml:timer');
	t.interval = Math.max(0, ms | 0);
	t.repeat = repeat;
	t.triggered.connect(() => {
		if (!repeat) clear(id);
		fn(...args);
	});
	timers.set(id, t);
	t.start();
	return id;
}

function clear(id) {
	const vc = getVirtualClock();
	if (vc && typeof vc.clearTimer === 'function') vc.clearTimer(id);
	const t = timers.get(id);
	if (!t) return;
	timers.delete(id);
	t.stop();
	t.destroy();
}

export function clearAllTimers() {
	const vc = getVirtualClock();
	if (vc && typeof vc.clearAll === 'function') vc.clearAll();
	for (const id of [...timers.keys()]) clear(id);
}

export function setTimeout(fn, ms = 0, ...args) {
	const vc = getVirtualClock();
	if (vc && typeof vc.setTimeout === 'function') {
		return vc.setTimeout(() => fn(...args), ms);
	}
	return timer(fn, ms, false, args);
}

export function setInterval(fn, ms = 0, ...args) {
	const vc = getVirtualClock();
	if (vc && typeof vc.setInterval === 'function') {
		return vc.setInterval(() => fn(...args), ms);
	}
	return timer(fn, ms, true, args);
}

export { clear as clearTimeout, clear as clearInterval };

// What cancels each request in flight; see net/fetch.js.
export const openRequests = new Set();

export function cancelAllRequests() {
	for (const cancel of [...openRequests]) cancel();
}

export function requestAnimationFrame(fn) {
	const vc = getVirtualClock();
	if (vc && typeof vc.requestAnimationFrame === 'function') {
		return vc.requestAnimationFrame(fn);
	}
	return timer(() => fn(Date.now()), 16, false, []);
}

export { clear as cancelAnimationFrame };

/** A font whose letters are all as wide. Only Linux and Android know the name `monospace`. */
export function monoFamily() {
	return { osx: 'Menlo', ios: 'Menlo', windows: 'Consolas' }[Qt.platform?.os] ?? 'monospace';
}
