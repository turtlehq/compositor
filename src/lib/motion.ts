import { resolveEffectiveMotion as resolveEffectiveMotionCore } from './core/motion.ts';
import type { Motion } from './core/types.ts';

export {
	type ClippedReflowBox,
	computeClippedReflowBox,
	computeReflowTransform,
	computeShakeOffset,
	computeTabFlipDeltas,
	cubicBezier,
	easeLayout,
	easeOutExpo,
	easeTab,
	GHOST_CLEANUP_GRACE_MS,
	GHOST_LERP_SPEED,
	LAYOUT_DURATION_MS,
	lerpRect,
	type LerpRectResult,
	type MotionCause,
	programmaticScrollBehavior,
	type ReflowTransform,
	reflowTransformStyle,
	RETIRE_DURATION_MS,
	SHAKE_DURATION_MS,
	shouldAnimateLayout,
	shouldAnimateTab,
	TAB_DURATION_MS,
	TAB_EXIT_DURATION_MS,
	TAB_FLIP_THRESHOLD_PX
} from './core/motion.ts';

/** True when the OS requests reduced motion. SSR-safe. */
export function prefersReducedMotion(): boolean {
	if (typeof window === 'undefined') return false;
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * User `motion` setting capped by `prefers-reduced-motion` (ADR-0006).
 * `full` → `reduced` when PRM is on; `reduced` and `none` unchanged.
 */
export function resolveEffectiveMotion(
	preference: Motion,
	systemReducedMotion = prefersReducedMotion()
): Motion {
	return resolveEffectiveMotionCore(preference, systemReducedMotion);
}
