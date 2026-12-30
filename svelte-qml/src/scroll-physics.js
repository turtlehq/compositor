// Elastic scrolling, ported from the TurtleOS library UI.
//
// Source of truth: turtleos config/omarchy/plugins/.shared/ElasticScroll.qml
// (used by trentbrew.library through ShellElasticScroll). This module keeps
// its math line for line; what it adds is a second axis and gesture latching,
// so nested scrollers behave like a browser's: the first scroller that can
// move along a gesture's direction owns the whole gesture.
//
// Pure JS with no Qt import: the QML shell (scroll-view.js) feeds it wheel
// events and frames, and node --test can drive it directly.

/** The library views' wheel step: content pixels per 120 units of wheel angle. */
export const LIBRARY_WHEEL_STEP = 48 * 2.8;

/** Phases of a wheel event, matching Qt.ScrollPhase. */
export const Phase = Object.freeze({ none: 0, begin: 1, update: 2, end: 3, momentum: 4 });

/** Modifier bits, matching Qt.KeyboardModifier. */
export const Modifier = Object.freeze({ shift: 0x02000000, control: 0x04000000, alt: 0x08000000, meta: 0x10000000 });

function setting(prefs, key, fallback, minimum, maximum) {
	const value = prefs[key];
	return typeof value === 'number' && Number.isFinite(value)
		? Math.min(maximum, Math.max(minimum, value))
		: fallback;
}

/**
 * The library's tuning, read from the same preferences the library reads
 * (~/.local/state/turtle-scroll.json), with the same keys, defaults and clamps.
 * `overrides` sets values directly, in tuning units, and wins.
 */
export function resolveTuning(preferences, overrides) {
	const prefs = preferences && typeof preferences === 'object' ? preferences : {};
	const fixedLimit = prefs.edgeStretchModel === 'fixedLimit';
	const easing = prefs.reboundEasing === 'inOutSine' || prefs.reboundEasing === 'inOutCubic'
		? prefs.reboundEasing : 'outCubic';
	return {
		wheelStep: LIBRARY_WHEEL_STEP,
		ignoredModifiers: Modifier.control | Modifier.meta,
		speedMultiplier: setting(prefs, 'scrollSpeedMultiplier', 1.75, 0.5, 4),
		friction: setting(prefs, 'frictionPerSecond', 2, 0.5, 8),
		fixedLimit,
		stretchLimit: setting(prefs, 'stretchLimitPx', 96, 16, 192),
		stretchCoefficient: fixedLimit ? 1 : setting(prefs, 'stretchCoefficient', 0.55, 0.05, 1),
		// An int property in the library, so fractions are dropped.
		reboundDuration: Math.trunc(setting(prefs, 'reboundDurationMs', 280, 80, 800)),
		maxFlickSpeed: setting(prefs, 'maxFlickSpeedPxPerSecond', 4800, 500, 8000),
		reboundEasing: easing,
		...(overrides ?? {})
	};
}

/** Qt's easing curves for the rebound NumberAnimation. */
export const easings = {
	outCubic: (t) => {
		const u = t - 1;
		return u * u * u + 1;
	},
	inOutSine: (t) => -0.5 * (Math.cos(Math.PI * t) - 1),
	inOutCubic: (t) => {
		const u = t * 2;
		if (u < 1) return 0.5 * u * u * u;
		const v = u - 2;
		return 0.5 * (v * v * v + 2);
	}
};

/** The visible offset for a given pull: grows quickly, then flattens out. */
export function stretchFor(pull, viewport, tuning) {
	const edge = tuning.fixedLimit ? tuning.stretchLimit : viewport;
	const k = tuning.fixedLimit ? 1 : tuning.stretchCoefficient;
	return edge > 0 ? edge * k * pull / (edge + Math.abs(k * pull)) : 0;
}

function newAxis(name) {
	return {
		name,
		pull: 0,
		speed: 0, // Signed pixels per second in gesture coordinates.
		wheelRemaining: 0, // Pending discrete wheel delta in content coordinates.
		lastSample: 0,
		sampleCount: 0,
		coasting: false,
		atEdge: false,
		gliding: false,
		rebound: null // { from, elapsed } while the pull animates back to 0.
	};
}

/**
 * One scroller for one scroll view.
 *
 * host: {
 *   enabled(axis)        whether the view scrolls along 'x' or 'y' at all
 *   bounds(axis)         { min, max } for the content position
 *   viewport(axis)       visible size along the axis
 *   position(axis)       current content position (contentX / contentY)
 *   setPosition(axis, v)
 *   setStretch(axis, px) the elastic offset to draw past an edge
 *   cancelFlick()        stop any native flick (optional)
 *   startFrames()        begin calling frame() every display frame
 * }
 */
export function createElasticScroller(host, initialTuning) {
	let tuning = initialTuning ?? resolveTuning();
	const axes = { x: newAxis('x'), y: newAxis('y') };
	const both = [axes.x, axes.y];

	// Gesture latching: idle, pending (fingers down, nothing moved yet),
	// mine (this view owns the gesture) or foreign (another view does).
	let gesture = 'idle';
	let idleRelease = 0; // Deadline (ms) for a phase-less gesture to count as released.

	function range(axis) {
		const b = host.bounds(axis.name);
		return { min: b.min, max: Math.max(b.min, b.max) };
	}

	function active(axis) {
		if (!host.enabled(axis.name)) return false;
		const { min, max } = range(axis);
		return max > min;
	}

	function pushStretch(axis) {
		host.setStretch(axis.name, stretchFor(axis.pull, host.viewport(axis.name), tuning));
	}

	function setPull(axis, value) {
		axis.pull = value;
		pushStretch(axis);
	}

	function moveBy(axis, delta) {
		let d = delta;
		// Reverse an existing stretch before moving back into the view.
		if (axis.pull * d < 0) {
			const undo = Math.sign(d) * Math.min(Math.abs(d), Math.abs(axis.pull));
			axis.pull += undo;
			d -= undo;
		}
		const { min, max } = range(axis);
		const requested = host.position(axis.name) - d;
		// Use the clamped target so rounding in the view cannot trigger an edge.
		const clamped = Math.max(min, Math.min(max, requested));
		host.setPosition(axis.name, clamped);
		setPull(axis, axis.pull + clamped - requested);
	}

	function stopMotion(axis) {
		axis.coasting = false;
		axis.gliding = false;
		axis.rebound = null;
		axis.speed = 0;
		axis.wheelRemaining = 0;
	}

	function catchScroll() {
		host.cancelFlick?.();
		idleRelease = 0;
		for (const axis of both) {
			stopMotion(axis);
			axis.lastSample = 0;
			axis.sampleCount = 0;
		}
	}

	function startRebound(axis) {
		axis.rebound = { from: axis.pull, elapsed: 0 };
		host.startFrames();
	}

	function queueWheelStep(axis, delta) {
		host.cancelFlick?.();
		idleRelease = 0;
		gesture = 'idle';
		axis.coasting = false;
		axis.rebound = null;
		setPull(axis, 0);
		axis.speed = 0;
		axis.lastSample = 0;
		axis.sampleCount = 0;
		if (axis.wheelRemaining * delta < 0) axis.wheelRemaining = 0;
		const { min, max } = range(axis);
		const now = host.position(axis.name);
		const desired = now + axis.wheelRemaining + delta;
		const clamped = Math.max(min, Math.min(max, desired));
		axis.wheelRemaining = clamped - now;
		if (Math.abs(axis.wheelRemaining) < 0.5) {
			host.setPosition(axis.name, clamped);
			axis.wheelRemaining = 0;
			axis.gliding = false;
			return;
		}
		axis.gliding = true;
		host.startFrames();
	}

	function releaseScroll(now) {
		gesture = 'idle';
		idleRelease = 0;
		for (const axis of both) {
			const hasMomentum = now - axis.lastSample < 100 && Math.abs(axis.speed) >= 100;
			if (hasMomentum && (axis.pull === 0
				|| (axis.sampleCount > 1 && Math.abs(axis.speed) >= 350 && axis.pull * axis.speed > 0))) {
				axis.atEdge = axis.pull !== 0;
				axis.coasting = true;
				host.startFrames();
			} else if (axis.pull !== 0) {
				startRebound(axis);
			}
		}
	}

	// Another view took the gesture: let go of any stretch held since touch-down.
	function yield_() {
		gesture = 'foreign';
		idleRelease = 0;
		for (const axis of both) if (axis.pull !== 0 && !axis.rebound) startRebound(axis);
	}

	function sample(axis, delta, now) {
		const elapsed = now - axis.lastSample;
		const fresh = axis.lastSample === 0 || elapsed > 90;
		const dt = fresh ? 16 : Math.max(4, elapsed);
		const limit = tuning.maxFlickSpeed;
		const s = Math.max(-limit, Math.min(limit, delta * 1000 / dt));
		axis.speed = fresh || s * axis.speed < 0 ? s : axis.speed + (s - axis.speed) * 0.45;
		axis.lastSample = now;
		axis.sampleCount = elapsed > 90 ? 1 : axis.sampleCount + 1;
		moveBy(axis, delta);
	}

	/**
	 * Handle one wheel event. Returns true when the view consumed it; false
	 * lets it fall through to an outer scroller.
	 *
	 * event: { phase, pixelX, pixelY, angleX, angleY, modifiers, now }
	 */
	function wheel(event) {
		const now = event.now ?? Date.now();
		const modifiers = event.modifiers ?? 0;
		if (modifiers & tuning.ignoredModifiers) return false;
		const phase = event.phase ?? Phase.none;
		let { pixelX = 0, pixelY = 0, angleX = 0, angleY = 0 } = event;
		// Shift turns a vertical mouse wheel sideways, as browsers do.
		if (modifiers & Modifier.shift && !pixelX && !angleX) {
			pixelX = pixelY; angleX = angleY; pixelY = 0; angleY = 0;
		}
		const canX = active(axes.x);
		const canY = active(axes.y);

		// A mouse wheel notch: glide by a fixed step.
		if (phase === Phase.none && pixelX === 0 && pixelY === 0) {
			if (gesture === 'mine') releaseScroll(now);
			let used = false;
			for (const [axis, can, angle] of [[axes.x, canX, angleX], [axes.y, canY, angleY]]) {
				if (!can || angle === 0) continue;
				if (tuning.wheelStep > 0) {
					queueWheelStep(axis, -angle / 120 * tuning.wheelStep);
					used = true;
				}
			}
			return used;
		}

		if (phase === Phase.begin) {
			// Fingers started moving: stop coasting here, but don't claim the
			// gesture until it moves in a direction this view can scroll.
			catchScroll();
			gesture = 'pending';
			return false;
		}
		if (phase === Phase.end || phase === Phase.momentum) {
			// Use our release curve even on backends that send momentum deltas.
			if (gesture === 'mine') {
				releaseScroll(now);
				return true;
			}
			if (gesture !== 'idle') yield_();
			gesture = 'idle';
			return false;
		}

		const dx = (pixelX || angleX / 120 * 48) * tuning.speedMultiplier;
		const dy = (pixelY || angleY / 120 * 48) * tuning.speedMultiplier;
		const movesMe = (canX && dx !== 0) || (canY && dy !== 0);

		if (gesture === 'foreign') return false;
		if (gesture !== 'mine') {
			if (!movesMe) {
				if (gesture === 'pending') yield_();
				return false;
			}
			// A fresh gesture can arrive as an update without ScrollBegin.
			if (gesture === 'idle') catchScroll();
			gesture = 'mine';
		}

		if (canX && dx) sample(axes.x, dx, now);
		if (canY && dy) sample(axes.y, dy, now);
		if (phase === Phase.none) {
			idleRelease = now + (axes.x.pull !== 0 || axes.y.pull !== 0 ? 140 : 70);
			host.startFrames();
		}
		return true;
	}

	function coastFrame(axis, dt) {
		if (axis.atEdge) {
			// A critically damped spring starts with the velocity left at impact.
			const rate = 4500 / tuning.reboundDuration;
			const slope = axis.speed + rate * axis.pull;
			if (tuning.reboundEasing !== 'outCubic') {
				// Carry the flick to its peak before handing off to the selected curve.
				const timeToPeak = axis.speed * axis.pull > 0 ? axis.speed / (rate * slope) : 0;
				if (timeToPeak <= dt) {
					setPull(axis, (axis.pull + slope * timeToPeak) * Math.exp(-rate * timeToPeak));
					axis.coasting = false;
					startRebound(axis);
					return;
				}
			}
			const decay = Math.exp(-rate * dt);
			const pull = (axis.pull + slope * dt) * decay;
			axis.speed = (axis.speed - rate * slope * dt) * decay;
			setPull(axis, pull);
			if (Math.abs(axis.pull) < 0.5 && Math.abs(axis.speed) < 10) {
				setPull(axis, 0);
				axis.coasting = false;
			}
			return;
		}
		const decay = Math.exp(-tuning.friction * dt);
		moveBy(axis, axis.speed * (1 - decay) / tuning.friction);
		axis.speed *= decay;
		axis.atEdge = axis.pull !== 0;
		if (!axis.atEdge && Math.abs(axis.speed) < 18) axis.coasting = false;
	}

	function glideFrame(axis, dt) {
		const alpha = 1 - Math.exp(-18 * dt);
		const step = Math.abs(axis.wheelRemaining) < 0.75 ? axis.wheelRemaining : axis.wheelRemaining * alpha;
		const { min, max } = range(axis);
		const now = host.position(axis.name);
		const target = Math.max(min, Math.min(max, now + step));
		host.setPosition(axis.name, target);
		axis.wheelRemaining -= step;
		if (Math.abs(axis.wheelRemaining) < 0.5 || Math.abs(target - now) < 0.01) {
			axis.wheelRemaining = 0;
			axis.gliding = false;
		}
	}

	function reboundFrame(axis, frameTime) {
		const r = axis.rebound;
		r.elapsed += frameTime * 1000;
		const t = Math.min(1, r.elapsed / tuning.reboundDuration);
		const ease = easings[tuning.reboundEasing] ?? easings.outCubic;
		setPull(axis, t >= 1 ? 0 : r.from * (1 - ease(t)));
		if (t >= 1) axis.rebound = null;
	}

	/**
	 * Advance one display frame. frameTime is in seconds, as FrameAnimation
	 * gives it. Returns true while there is more to animate.
	 */
	function frame(frameTime, now = Date.now()) {
		const raw = frameTime > 0 ? frameTime : 0.016;
		const dt = Math.min(raw, 0.05);
		for (const axis of both) {
			if (axis.coasting) coastFrame(axis, dt);
			if (axis.gliding) glideFrame(axis, dt);
			if (axis.rebound) reboundFrame(axis, raw);
		}
		if (idleRelease && now >= idleRelease && gesture === 'mine') releaseScroll(now);
		return busy();
	}

	function busy() {
		return Boolean(idleRelease) || both.some((a) => a.coasting || a.gliding || a.rebound);
	}

	/** Jump by a page, gliding like a wheel step (scrollbar track clicks). */
	function page(axisName, direction) {
		const axis = axes[axisName];
		if (!active(axis)) return;
		queueWheelStep(axis, direction * host.viewport(axisName) * 0.875);
	}

	/** Stop everything at once and drop any stretch (unmount, hide). */
	function reset() {
		catchScroll();
		gesture = 'idle';
		for (const axis of both) setPull(axis, 0);
	}

	return {
		wheel,
		frame,
		busy,
		page,
		reset,
		catch: catchScroll,
		get tuning() { return tuning; },
		setTuning(next) {
			tuning = next;
			for (const axis of both) pushStretch(axis);
		},
		/** Read-only view of the state, for tests and debugging. */
		state(axisName) {
			const a = axes[axisName];
			return { pull: a.pull, speed: a.speed, wheelRemaining: a.wheelRemaining, coasting: a.coasting, gliding: a.gliding, rebounding: Boolean(a.rebound), gesture };
		}
	};
}
