// Trackpad ticks for Horizon controls. The native SvelteQml.Haptic plugin
// (native/haptic) runs `turtle-haptic` on Linux and NSHapticFeedbackManager on
// macOS; elsewhere, in the browser, or with `--no-haptic` / `?no-haptic`,
// tick() does nothing. On Linux each pulse starts a Python CLI (~70 ms to
// launch), so ticks closer than HAPTIC_MIN_GAP are dropped: a fast turn or drag
// clicks on some steps, not all.
import { noHapticOnQml } from './no-haptic.js';

export const HAPTIC_MIN_GAP = 55;

export const HAPTIC_KINDS = {
	detent: { wave: 'press', intensity: 30 },
	home: { wave: 'press', intensity: 70 },
	stop: { wave: 'deep', intensity: 80 },
	toggle: { wave: 'press', intensity: 60 },
	// Force Touch deep click: picking up a window with a deep press and drag.
	force: { wave: 'deep', intensity: 100 }
};

export function hapticFor(kind) {
	return HAPTIC_KINDS[kind] || HAPTIC_KINDS.detent;
}

export function createHaptics({ pulse = null, now = () => Date.now(), minGap = HAPTIC_MIN_GAP, enabled = true } = {}) {
	let send = typeof pulse === 'function' ? pulse : null;
	let on = Boolean(enabled);
	let last = -Infinity;

	return {
		get available() {
			return on && send !== null;
		},
		setEnabled(value) {
			on = Boolean(value);
		},
		setPulse(fn) {
			send = typeof fn === 'function' ? fn : null;
		},
		tick(kind = 'detent') {
			if (!on || send === null) return false;
			const at = now();
			if (at - last < minGap) return false;
			last = at;
			const spec = hapticFor(kind);
			return send(spec.wave, spec.intensity) !== false;
		},
		reset() {
			last = -Infinity;
		}
	};
}

const haptics = createHaptics();

/** One tick: kind is "detent" | "home" | "stop" | "toggle" | "force". */
export function tick(kind = 'detent') {
	return haptics.tick(kind);
}

export function hapticsAvailable() {
	return haptics.available;
}

/** Attach the native bridge to `stage`. Returns a function that lets it go. */
export function watchHaptics(stage) {
	if (noHapticOnQml()) return () => {};
	try {
		if (typeof Qt === 'undefined' || typeof Qt.createQmlObject !== 'function') return () => {};
		const bridge = Qt.createQmlObject(
			'import SvelteQml.Haptic\nHaptic {}',
			stage,
			'svelte-qml:haptic'
		);
		if (!bridge.available) {
			bridge.destroy();
			return () => {};
		}
		haptics.setPulse((wave, intensity) => bridge.pulse(wave, intensity));
		return () => {
			haptics.setPulse(null);
			haptics.reset();
			bridge.destroy();
		};
	} catch {
		// Plugin not built, or another platform: no ticks.
		return () => {};
	}
}
