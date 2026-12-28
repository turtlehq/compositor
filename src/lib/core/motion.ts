// Pure-TS, QV4-safe (ES2020) motion math and gating helpers (ADR-0010, ADR-0012).
// Zero DOM, CSS, or Svelte imports so it runs unchanged in Web and svelte-qml.

import type { Rect } from './rectSolver.ts';
import type { Motion } from './types.ts';

/** Spatial layout reflow duration matching Turtle brand system `--duration-layout` (ADR-0010). */
export const LAYOUT_DURATION_MS = 280;

/** Local tab strip motion duration matching Turtle brand system `--duration-tab` (ADR-0010). */
export const TAB_DURATION_MS = 170;

/** Retiring pane fade-out ghost duration (`max(90, 0.30s * 500)` from mock, TRL-20). */
export const RETIRE_DURATION_MS = 150;

/** Closing tab exit clone duration (`round(170 * 0.8)` from mock, TRL-20). */
export const TAB_EXIT_DURATION_MS = 136;

/** Minimum horizontal shift (px) before sibling tab FLIP animates (TRL-20). */
export const TAB_FLIP_THRESHOLD_PX = 1;

/** Grace window (ms) added to `transitionend` fallback timers for ghost/clone cleanup (TRL-20). */
export const GHOST_CLEANUP_GRACE_MS = 80;

/** Blocked min-size split shake duration (ms). */
export const SHAKE_DURATION_MS = 340;

/** Exponential smoothing speed for the gliding drop ghost (1/s). */
export const GHOST_LERP_SPEED = 24;

export type MotionCause = 'pointer' | 'keyboard';

/**
 * User `motion` setting capped by the system reduced-motion flag (ADR-0006, ADR-0012).
 * `full` → `reduced` when `systemReducedMotion` is true; `reduced` and `none` unchanged.
 */
export function resolveEffectiveMotion(preference: Motion, systemReducedMotion = false): Motion {
	if (!systemReducedMotion) return preference;
	return preference === 'full' ? 'reduced' : preference;
}

/** Scroll behavior for engine-driven tab-strip scrolling (ADR-0006). */
export function programmaticScrollBehavior(motion: Motion): 'smooth' | 'instant' {
	return motion === 'full' ? 'smooth' : 'instant';
}

/** Exponential ease-out curve for spatial layout reflow (ADR-0010). */
export function easeOutExpo(t: number): number {
	if (t <= 0) return 0;
	if (t >= 1) return 1;
	return 1 - Math.pow(2, -10 * t);
}

/**
 * Deterministic cubic-bezier easing helper (ES2020 QV4-safe).
 * Uses Newton-Raphson iterations with bisection fallback.
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
	const cx = 3 * x1;
	const bx = 3 * (x2 - x1) - cx;
	const ax = 1 - cx - bx;
	const cy = 3 * y1;
	const by = 3 * (y2 - y1) - cy;
	const ay = 1 - cy - by;

	const sampleX = (u: number) => ((ax * u + bx) * u + cx) * u;
	const sampleY = (u: number) => ((ay * u + by) * u + cy) * u;
	const sampleDX = (u: number) => (3 * ax * u + 2 * bx) * u + cx;

	return (t: number): number => {
		if (t <= 0) return 0;
		if (t >= 1) return 1;

		let u = t;
		for (let i = 0; i < 6; i++) {
			const xErr = sampleX(u) - t;
			if (Math.abs(xErr) < 1e-6) return sampleY(u);
			const dx = sampleDX(u);
			if (Math.abs(dx) < 1e-6) break;
			u -= xErr / dx;
			if (u < 0 || u > 1) break;
		}

		let lo = 0;
		let hi = 1;
		u = t;
		for (let i = 0; i < 16; i++) {
			const x = sampleX(u);
			if (Math.abs(x - t) < 1e-6) break;
			if (x < t) lo = u;
			else hi = u;
			u = (lo + hi) * 0.5;
		}
		return sampleY(u);
	};
}

/** Out Expo layout curve matching `--ease-layout` (`cubic-bezier(0.16, 1, 0.3, 1)`). */
export const easeLayout = cubicBezier(0.16, 1, 0.3, 1);

/** Snappy tab curve matching `--ease-tab` (`cubic-bezier(0.2, 0, 0, 1)`). */
export const easeTab = cubicBezier(0.2, 0, 0, 1);

/**
 * Spatial pane reflow animates only for pointer-initiated changes when
 * effective motion is `full`; keyboard-initiated changes stay instant (ADR-0010).
 */
export function shouldAnimateLayout(motion: Motion, cause: MotionCause): boolean {
	return motion === 'full' && cause === 'pointer';
}

/** Local tab pill / strip animations run only when effective motion is `full`. */
export function shouldAnimateTab(motion: Motion): boolean {
	return motion === 'full';
}

export interface ReflowTransform {
	tx: number;
	ty: number;
	clipRight: number;
	clipBottom: number;
	active: boolean;
}

/**
 * Translate + Clip delta from `from` to `to` at eased progress `p` in `[0, 1]`.
 * Never scales panes, keeping text crisp and corner radii undistorted.
 */
export function computeReflowTransform(from: Rect, to: Rect, easedProgress: number): ReflowTransform {
	const clamped = easedProgress <= 0 ? 0 : easedProgress >= 1 ? 1 : easedProgress;
	const rem = 1 - clamped;
	if (rem <= 0.0005) {
		return { tx: 0, ty: 0, clipRight: 0, clipBottom: 0, active: false };
	}
	return {
		tx: (from.x - to.x) * rem,
		ty: (from.y - to.y) * rem,
		clipRight: Math.max(0, (to.w - from.w) * rem),
		clipBottom: Math.max(0, (to.h - from.h) * rem),
		active: true
	};
}

/** Inline CSS string for an active `ReflowTransform`, or empty string at rest. */
export function reflowTransformStyle(tf: ReflowTransform): string {
	if (!tf.active) return '';
	return `transform: translate3d(${tf.tx.toFixed(2)}px, ${tf.ty.toFixed(2)}px, 0); clip-path: inset(0px ${tf.clipRight.toFixed(2)}px ${tf.clipBottom.toFixed(2)}px 0px);`;
}

export interface ClippedReflowBox {
	x: number;
	y: number;
	w: number;
	h: number;
	active: boolean;
}

/**
 * Outer clipping-box equivalent of `computeReflowTransform` for renderers without
 * CSS `clip-path` (such as Qt/svelte-qml). The inner pane/view stays at its final
 * solved size while the outer `overflow-hidden` wrapper animates this box.
 */
export function computeClippedReflowBox(
	from: Rect,
	to: Rect,
	easedProgress: number
): ClippedReflowBox {
	const tf = computeReflowTransform(from, to, easedProgress);
	return {
		x: to.x + tf.tx,
		y: to.y + tf.ty,
		w: Math.max(0, to.w - tf.clipRight),
		h: Math.max(0, to.h - tf.clipBottom),
		active: tf.active
	};
}

export interface LerpRectResult {
	rect: Rect;
	settled: boolean;
}

/**
 * Frame-rate-independent exponential smoothing between `current` and `target` rects.
 * Clamps `dtSec` to `[0.001, 0.05]` and snaps when the largest edge delta is below `epsilon`.
 */
export function lerpRect(
	current: Rect,
	target: Rect,
	dtSec: number,
	speed: number = GHOST_LERP_SPEED,
	epsilon: number = 0.5
): LerpRectResult {
	const dt = Math.min(0.05, Math.max(0.001, dtSec));
	const k = 1 - Math.exp(-dt * speed);
	const nx = current.x + (target.x - current.x) * k;
	const ny = current.y + (target.y - current.y) * k;
	const nw = current.w + (target.w - current.w) * k;
	const nh = current.h + (target.h - current.h) * k;
	const maxDelta = Math.max(
		Math.abs(nx - target.x),
		Math.abs(ny - target.y),
		Math.abs(nw - target.w),
		Math.abs(nh - target.h)
	);
	if (maxDelta < epsilon) {
		return {
			rect: { x: target.x, y: target.y, w: target.w, h: target.h },
			settled: true
		};
	}
	return {
		rect: { x: nx, y: ny, w: nw, h: nh },
		settled: false
	};
}

/**
 * Damped horizontal shake offset (px) for blocked min-size split feedback.
 * Returns `0` at or outside `[0, 1]`.
 */
export function computeShakeOffset(progress: number, amplitudePx: number = 5): number {
	if (progress <= 0 || progress >= 1) return 0;
	return Math.sin(progress * Math.PI * 5) * (1 - progress) * amplitudePx;
}

/**
 * Compute horizontal FLIP offsets (`prevLeft - nextLeft`) for surviving sibling
 * tabs after a create, close, reorder, or cross-pane drop (TRL-20).
 * Deltas smaller than `thresholdPx` are omitted to avoid sub-pixel jitter.
 */
export function computeTabFlipDeltas(
	prevLefts: ReadonlyMap<string, number>,
	nextLefts: ReadonlyMap<string, number>,
	thresholdPx: number = TAB_FLIP_THRESHOLD_PX
): Map<string, number> {
	const deltas = new Map<string, number>();
	for (const [id, nextLeft] of nextLefts) {
		const prevLeft = prevLefts.get(id);
		if (prevLeft === undefined) continue;
		const dx = prevLeft - nextLeft;
		if (Math.abs(dx) >= thresholdPx) {
			deltas.set(id, dx);
		}
	}
	return deltas;
}

