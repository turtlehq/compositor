import type { Motion } from './types.ts';

/** True when the OS requests reduced motion. SSR-safe. */
export function prefersReducedMotion(): boolean {
	if (typeof window === 'undefined') return false;
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * User `motion` setting capped by `prefers-reduced-motion` (ADR-0006).
 * `full` → `reduced` when PRM is on; `reduced` and `none` unchanged.
 */
export function resolveEffectiveMotion(preference: Motion): Motion {
	if (!prefersReducedMotion()) return preference;
	return preference === 'full' ? 'reduced' : preference;
}

/** Scroll behavior for engine-driven tab-strip scrolling (ADR-0006). */
export function programmaticScrollBehavior(motion: Motion): ScrollBehavior {
	return motion === 'full' ? 'smooth' : 'instant';
}
