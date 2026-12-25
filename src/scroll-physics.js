/** Max pixels past `[min, max]` for wheel rubber-band overscroll. */
export const MAX_OVERSHOOT = 80;

/** Fraction of wheel delta applied when pulling past bounds. */
export const RUBBER_BAND_RESISTANCE = 0.35;

const SNAP_IDLE_MS = 120;

// A mouse wheel notch is 120 units and scrolls 72px, like Qt's own Flickable.
const WHEEL_PX_PER_UNIT = 0.6;

/**
 * Apply a scroll delta with rubber-band resistance outside [min, max].
 * In-range motion is linear; past bounds the delta is scaled and capped.
 */
export function applyRubberBandDelta(pos, min, max, delta, options = {}) {
	const maxOvershoot = options.maxOvershoot ?? MAX_OVERSHOOT;
	const resistance = options.resistance ?? RUBBER_BAND_RESISTANCE;
	if (delta === 0) return pos;

	const linear = pos + delta;
	if (linear >= min && linear <= max) return linear;

	const next = pos + delta * resistance;
	if (next < min) return Math.max(min - maxOvershoot, next);
	if (next > max) return Math.min(max + maxOvershoot, next);
	return next;
}

export function clampOvershoot(pos, min, max, maxOvershoot = MAX_OVERSHOOT) {
	return Math.max(min - maxOvershoot, Math.min(max + maxOvershoot, pos));
}

export function clampToBounds(pos, min, max) {
	return Math.max(min, Math.min(max, pos));
}

export function flickableAxisRange(flickable, axis) {
	if (axis === 'y') {
		const max = Math.max(0, flickable.contentHeight - flickable.height);
		return { min: 0, max, prop: 'contentY' };
	}
	const max = Math.max(0, flickable.contentWidth - flickable.width);
	return { min: 0, max, prop: 'contentX' };
}

/**
 * Wheel / trackpad step for a Flickable axis (QML Flickable API).
 */
export function applyFlickableWheelDelta(flickable, axis, delta, options) {
	if (!delta) return false;
	const { min, max, prop } = flickableAxisRange(flickable, axis);
	if (max === min) return false; // nothing to scroll: leave the wheel to the page
	const next = applyRubberBandDelta(flickable[prop], min, max, delta, options);
	if (next === flickable[prop]) return false;
	flickable[prop] = next;
	return true;
}

/**
 * If content position is outside bounds, animate snap to [min, max].
 */
export function snapFlickableToBounds(flickable, axis, Qt) {
	if (!flickable || typeof Qt?.createQmlObject !== 'function') return;
	const { min, max, prop } = flickableAxisRange(flickable, axis);
	const cur = flickable[prop];
	const target = clampToBounds(cur, min, max);
	if (target === cur) return;

	if (!flickable._sqSnapAnims) flickable._sqSnapAnims = {};
	let entry = flickable._sqSnapAnims[prop];
	if (!entry) {
		const anim = Qt.createQmlObject(
			`import QtQuick
			NumberAnimation {
				duration: 180
				easing.type: Easing.OutCubic
			}`,
			flickable,
			'svelte-qml:scroll-snap'
		);
		entry = { anim };
		flickable._sqSnapAnims[prop] = entry;
	}
	const { anim } = entry;
	anim.target = flickable;
	anim.property = prop;
	anim.to = target;
	anim.from = cur;
	anim.restart();
}

/**
 * Attach wheel rubber-band + idle snap-back to a Qt Quick Flickable.
 */
export function bindFlickableWheel(flickable) {
	if (!flickable || flickable._sqWheelBound) return;
	if (typeof Qt === 'undefined' || typeof Qt.createQmlObject !== 'function') return;
	flickable._sqWheelBound = true;
	flickable.boundsBehavior = 1; // Flickable.DragAndOvershootBounds

	const snapIdleMs = SNAP_IDLE_MS;
	let snapTimer = null;

	const scheduleSnap = () => {
		if (snapTimer) clearTimeout(snapTimer);
		snapTimer = setTimeout(() => {
			snapTimer = null;
			snapFlickableToBounds(flickable, 'y', Qt);
			snapFlickableToBounds(flickable, 'x', Qt);
		}, snapIdleMs);
	};

	flickable._sqOnWheel = (pixelDy, pixelDx, angleDy, angleDx) => {
		let dy = pixelDy;
		if (dy === 0) dy = angleDy * WHEEL_PX_PER_UNIT;
		let dx = pixelDx;
		if (dx === 0) dx = angleDx * WHEEL_PX_PER_UNIT;
		const movedY = applyFlickableWheelDelta(flickable, 'y', -dy);
		const movedX = applyFlickableWheelDelta(flickable, 'x', -dx);
		if (movedY || movedX) scheduleSnap();
		return movedY || movedX;
	};

	// The handler's own `parent` is the Flickable's contentItem, so it is told
	// which view to scroll. An event it does not accept goes on to the page.
	const handler = Qt.createQmlObject(
		`import QtQuick
		WheelHandler {
			property var view: null
			onWheel: (event) => {
				event.accepted = view._sqOnWheel(event.pixelDelta.y, event.pixelDelta.x, event.angleDelta.y, event.angleDelta.x);
			}
		}`,
		flickable,
		'svelte-qml:wheel'
	);
	handler.view = flickable;
}