import { resolveEffectiveMotion as resolveEffectiveMotionCore } from './core/motion.ts';
import type { Motion } from './core/types.ts';

export {
	ANIMATION_TREE_PARENTS,
	type AnimationCurveName,
	type AnimationLeafId,
	type AnimationNodeConfig,
	type AnimationStyle,
	type AnimationTreeOverrides,
	type ClippedReflowBox,
	computeClippedReflowBox,
	computePaneEntryFromRect,
	computeReflowTransform,
	computeShakeOffset,
	computeTabFlipDeltas,
	createSpringRectState,
	cubicBezier,
	DEFAULT_ANIMATION_TREE,
	easeLayout,
	easeOutExpo,
	easeTab,
	evaluateSpring,
	GHOST_CLEANUP_GRACE_MS,
	GHOST_LERP_SPEED,
	inferPaneEntrySide,
	LAYOUT_DURATION_MS,
	layoutPaneRectsChanged,
	lerpRect,
	type LerpRectResult,
	type MotionCause,
	type PaneEntrySide,
	programmaticScrollBehavior,
	type ReflowTransform,
	reflowTransformStyle,
	resolveAnimationLeaf,
	type ResolvedAnimationSpec,
	RETIRE_DURATION_MS,
	SHAKE_DURATION_MS,
	shouldAnimateLayout,
	shouldAnimateTab,
	SPRING_LAYOUT,
	SPRING_RUBBER,
	SPRING_TAB,
	springDampingRatio,
	springFromResponse,
	type SpringParams,
	springParamsForCurve,
	type SpringRectState,
	type SpringRectStepResult,
	type SpringSample,
	type SpringStepResult,
	stepSpring1D,
	stepSpringRect,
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
