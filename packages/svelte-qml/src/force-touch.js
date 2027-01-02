// Force Touch pressure for Mac trackpads, as the QML type SvelteQml.Haptic
// ForceTouch. The shape matches Linux hypr-force-drag: a deep click within
// maxPreDragPx of pointer down starts a move, and the drag holds until pointer
// up even if pressure relaxes. Elsewhere, in the browser, and with --no-haptic
// there is no bridge and nothing fires.
import { noHapticOnQml } from './no-haptic.js';

export const FORCE_DRAG_MAX_MOVE_PX = 32;

export function createForceDrag({ maxPreDragPx = FORCE_DRAG_MAX_MOVE_PX, onStart = null } = {}) {
	let down = false;
	let triggered = false;
	let deep = false;
	let startX = 0;
	let startY = 0;
	let x = 0;
	let y = 0;

	return {
		get down() {
			return down;
		},
		get dragging() {
			return triggered && down;
		},
		get deep() {
			return deep;
		},
		pointerDown(px, py) {
			down = true;
			triggered = false;
			deep = false;
			startX = x = px;
			startY = y = py;
		},
		pointerMove(px, py) {
			x = px;
			y = py;
		},
		pointerUp() {
			down = false;
			triggered = false;
			deep = false;
		},
		// Returns true when this pressure event started the drag.
		pressure(value, stage) {
			const nowDeep = stage >= 2;
			if (!nowDeep) {
				deep = false;
				return false;
			}
			if (deep) return false;
			deep = true;
			if (!down || triggered) return false;
			if (maxPreDragPx > 0 && Math.hypot(x - startX, y - startY) > maxPreDragPx) return false;
			triggered = true;
			onStart?.({ x, y, pressure: value, stage });
			return true;
		},
		reset() {
			down = false;
			triggered = false;
			deep = false;
		}
	};
}

const deepListeners = new Set();
const releaseListeners = new Set();

export function onDeepPress(fn) {
	deepListeners.add(fn);
	return () => deepListeners.delete(fn);
}

export function onDeepRelease(fn) {
	releaseListeners.add(fn);
	return () => releaseListeners.delete(fn);
}

let activeBridge = null;

export function forceTouchAvailable() {
	return Boolean(activeBridge && activeBridge.available);
}

/** Attach the native bridge to `stage`. Returns a function that lets it go. */
export function watchForceTouch(stage) {
	if (noHapticOnQml()) return () => {};
	if (typeof Qt === 'undefined' || typeof Qt.createQmlObject !== 'function') return () => {};
	let bridge;
	try {
		bridge = Qt.createQmlObject('import SvelteQml.Haptic\nForceTouch {}', stage, 'svelte-qml:force-touch');
	} catch {
		return () => {};
	}
	if (!bridge.available) {
		bridge.destroy();
		return () => {};
	}
	const onDeep = () => {
		for (const fn of [...deepListeners]) fn();
	};
	const onRelease = () => {
		for (const fn of [...releaseListeners]) fn();
	};
	bridge.deepPress.connect(onDeep);
	bridge.deepRelease.connect(onRelease);
	activeBridge = bridge;
	return () => {
		if (activeBridge === bridge) activeBridge = null;
		try {
			bridge.deepPress.disconnect(onDeep);
			bridge.deepRelease.disconnect(onRelease);
		} catch {}
		bridge.destroy();
	};
}
