// Whether the person asked the system for less movement. system.js and
// system-web.js keep it up to date, for `motion-safe:`, `motion-reduce:` and
// components that run their own animation.
let reduced = false;
const listeners = new Set();

export const prefersReducedMotion = () => reduced;

export function setReducedMotion(value) {
	if (value === reduced) return;
	reduced = value;
	for (const fn of [...listeners]) fn();
}

/** Calls `fn` after each change. Returns a function that stops it. */
export function onMotionChange(fn) {
	listeners.add(fn);
	return () => listeners.delete(fn);
}
