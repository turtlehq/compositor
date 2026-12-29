// Pure-TS, QV4-safe (ES2020) motion math and gating helpers (ADR-0010, ADR-0012).
// Zero DOM, CSS, or Svelte imports so it runs unchanged in Web and svelte-qml.

import type { Rect } from './rectSolver.ts';
import type { Motion } from './types.ts';

/** Spatial layout reflow duration matching Turtle brand system `--duration-layout` (ADR-0010). */
export const LAYOUT_DURATION_MS = 280;

/** Local tab strip motion duration matching Turtle brand system `--duration-tab` (ADR-0010). */
export const TAB_DURATION_MS = 300;

/** Retiring pane fade-out ghost duration (`max(90, 0.30s * 500)` from mock, TRL-20). */
export const RETIRE_DURATION_MS = 150;

/** Closing tab exit clone duration (`round(170 * 0.8)` from mock, TRL-20). */
export const TAB_EXIT_DURATION_MS = 240;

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
export const easeTab = cubicBezier(0.65, 0, 0.35, 1);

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
export function computeReflowTransform(
	from: Rect,
	to: Rect,
	easedProgress: number
): ReflowTransform {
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

// ── Analytical 2nd-order spring solver (Hyprland / Apple / Turtle brand parity) ──

export interface SpringParams {
	mass: number;
	stiffness: number;
	damping: number;
}

export interface SpringSample {
	position: number;
	velocity: number;
}

export interface SpringStepResult {
	value: number;
	velocity: number;
	settled: boolean;
}

export interface SpringRectState {
	x: number;
	y: number;
	w: number;
	h: number;
	vx: number;
	vy: number;
	vw: number;
	vh: number;
}

export interface SpringRectStepResult {
	state: SpringRectState;
	rect: Rect;
	settled: boolean;
}

/**
 * Convert Apple / Turtle `(responseSec, dampingRatio)` into `{ mass, stiffness, damping }`.
 * `dampingRatio = 1` is critically damped (no bounce); `< 1` underdamped; `> 1` overdamped.
 */
export function springFromResponse(
	responseSec: number,
	dampingRatio: number,
	mass: number = 1
): SpringParams {
	const safeResp = Math.max(0.02, responseSec);
	const safeMass = Math.max(0.01, mass);
	const safeZeta = Math.max(0.05, dampingRatio);
	const omega = (2 * Math.PI) / safeResp;
	const stiffness = safeMass * omega * omega;
	const damping = 2 * safeZeta * Math.sqrt(stiffness * safeMass);
	return { mass: safeMass, stiffness, damping };
}

/** Damping ratio `ζ = c / (2 * sqrt(k * m))` (1 = critical, < 1 = underdamped, > 1 = overdamped). */
export function springDampingRatio(params: SpringParams): number {
	const denom = 2 * Math.sqrt(Math.max(1e-6, params.stiffness * params.mass));
	return params.damping / denom;
}

/**
 * Closed-form unit spring response `0 -> 1` at `tSec >= 0` with `initialVelocity` (1/s).
 * Unconditionally stable across underdamped, critically damped, and overdamped regimes.
 */
export function evaluateSpring(
	tSec: number,
	params: SpringParams,
	initialVelocity: number = 0
): SpringSample {
	if (tSec <= 0) return { position: 0, velocity: initialVelocity };
	const m = Math.max(1e-4, params.mass);
	const k = Math.max(1e-4, params.stiffness);
	const c = Math.max(0, params.damping);
	const omega = Math.sqrt(k / m);
	const zeta = c / (2 * Math.sqrt(k * m));

	// Displacement from target: y(t) = x(t) - 1, with y(0) = -1, y'(0) = v0
	const y0 = -1;
	const v0 = initialVelocity;

	if (zeta < 1 - 1e-4) {
		const omegaD = omega * Math.sqrt(1 - zeta * zeta);
		const decay = Math.exp(-zeta * omega * tSec);
		const cos = Math.cos(omegaD * tSec);
		const sin = Math.sin(omegaD * tSec);
		const a = y0;
		const b = (v0 + zeta * omega * y0) / omegaD;
		const y = decay * (a * cos + b * sin);
		const dy =
			decay * ((-zeta * omega * a + omegaD * b) * cos + (-zeta * omega * b - omegaD * a) * sin);
		return { position: 1 + y, velocity: dy };
	}

	if (zeta <= 1 + 1e-4) {
		const decay = Math.exp(-omega * tSec);
		const a = y0;
		const b = v0 + omega * y0;
		const y = decay * (a + b * tSec);
		const dy = decay * (b - omega * (a + b * tSec));
		return { position: 1 + y, velocity: dy };
	}

	const root = Math.sqrt(zeta * zeta - 1);
	const r1 = -omega * (zeta - root);
	const r2 = -omega * (zeta + root);
	const denom = r1 - r2;
	const c1 = (v0 - r2 * y0) / denom;
	const c2 = (r1 * y0 - v0) / denom;
	const e1 = Math.exp(r1 * tSec);
	const e2 = Math.exp(r2 * tSec);
	const y = c1 * e1 + c2 * e2;
	const dy = c1 * r1 * e1 + c2 * r2 * e2;
	return { position: 1 + y, velocity: dy };
}

/**
 * Advance a 1D spring from `(current, velocity)` toward `target` over `dtSec` (clamped `[0.001, 0.05]`).
 * Preserves velocity across mid-flight target changes.
 */
export function stepSpring1D(
	current: number,
	velocity: number,
	target: number,
	dtSec: number,
	params: SpringParams,
	posEpsilon: number = 0.35,
	velEpsilon: number = 2
): SpringStepResult {
	const delta = target - current;
	if (Math.abs(delta) < posEpsilon && Math.abs(velocity) < velEpsilon) {
		return { value: target, velocity: 0, settled: true };
	}
	const dt = Math.min(0.05, Math.max(0.001, dtSec));
	const m = Math.max(1e-4, params.mass);
	const k = Math.max(1e-4, params.stiffness);
	const c = Math.max(0, params.damping);
	const omega = Math.sqrt(k / m);
	const zeta = c / (2 * Math.sqrt(k * m));

	// Solve homogeneous ODE for y(t) = x(t) - target, y(0) = -delta, y'(0) = velocity
	const y0 = -delta;
	const v0 = velocity;
	let y = 0;
	let dy = 0;

	if (zeta < 1 - 1e-4) {
		const omegaD = omega * Math.sqrt(1 - zeta * zeta);
		const decay = Math.exp(-zeta * omega * dt);
		const cos = Math.cos(omegaD * dt);
		const sin = Math.sin(omegaD * dt);
		const a = y0;
		const b = (v0 + zeta * omega * y0) / omegaD;
		y = decay * (a * cos + b * sin);
		dy = decay * ((-zeta * omega * a + omegaD * b) * cos + (-zeta * omega * b - omegaD * a) * sin);
	} else if (zeta <= 1 + 1e-4) {
		const decay = Math.exp(-omega * dt);
		const a = y0;
		const b = v0 + omega * y0;
		y = decay * (a + b * dt);
		dy = decay * (b - omega * (a + b * dt));
	} else {
		const root = Math.sqrt(zeta * zeta - 1);
		const r1 = -omega * (zeta - root);
		const r2 = -omega * (zeta + root);
		const denom = r1 - r2;
		const c1 = (v0 - r2 * y0) / denom;
		const c2 = (r1 * y0 - v0) / denom;
		const e1 = Math.exp(r1 * dt);
		const e2 = Math.exp(r2 * dt);
		y = c1 * e1 + c2 * e2;
		dy = c1 * r1 * e1 + c2 * r2 * e2;
	}

	const nextVal = target + y;
	if (Math.abs(target - nextVal) < posEpsilon && Math.abs(dy) < velEpsilon) {
		return { value: target, velocity: 0, settled: true };
	}
	return { value: nextVal, velocity: dy, settled: false };
}

export function createSpringRectState(rect: Rect): SpringRectState {
	return {
		x: rect.x,
		y: rect.y,
		w: rect.w,
		h: rect.h,
		vx: 0,
		vy: 0,
		vw: 0,
		vh: 0
	};
}

/**
 * Advance a 4-edge `SpringRectState` toward `target` with full velocity continuity.
 */
export function stepSpringRect(
	state: SpringRectState,
	target: Rect,
	dtSec: number,
	params: SpringParams,
	posEpsilon: number = 0.4,
	velEpsilon: number = 2
): SpringRectStepResult {
	const sx = stepSpring1D(state.x, state.vx, target.x, dtSec, params, posEpsilon, velEpsilon);
	const sy = stepSpring1D(state.y, state.vy, target.y, dtSec, params, posEpsilon, velEpsilon);
	const sw = stepSpring1D(state.w, state.vw, target.w, dtSec, params, posEpsilon, velEpsilon);
	const sh = stepSpring1D(state.h, state.vh, target.h, dtSec, params, posEpsilon, velEpsilon);
	const settled = sx.settled && sy.settled && sw.settled && sh.settled;
	const nextState: SpringRectState = {
		x: sx.value,
		y: sy.value,
		w: sw.value,
		h: sh.value,
		vx: sx.velocity,
		vy: sy.velocity,
		vw: sw.velocity,
		vh: sh.velocity
	};
	return {
		state: nextState,
		rect: { x: sx.value, y: sy.value, w: sw.value, h: sh.value },
		settled
	};
}

/** Critically damped spatial layout spring (`response = 0.26s, ζ = 1.0`, zero bounce). */
export const SPRING_LAYOUT: SpringParams = springFromResponse(0.26, 1.0);

/** Critically damped local tab-pill spring (`response = 0.17s, ζ = 1.0`, snappy zero bounce). */
export const SPRING_TAB: SpringParams = springFromResponse(0.17, 1.0);

/** Slightly underdamped gesture/throw spring (`response = 0.32s, ζ = 0.78`). */
export const SPRING_RUBBER: SpringParams = springFromResponse(0.32, 0.78);

// ── Hyprland-inspired inheriting Animation Tree ──

export type AnimationLeafId =
	| 'global'
	| 'panes'
	| 'panesIn'
	| 'panesMove'
	| 'panesOut'
	| 'tabs'
	| 'tabsIn'
	| 'tabsMove'
	| 'tabsOut'
	| 'overlays'
	| 'overlaysIn'
	| 'overlaysOut'
	| 'workspaces'
	| 'fadeSwitch';

export type AnimationStyle = 'none' | 'slide' | 'slidefade' | 'popin' | 'fade';

export type AnimationCurveName =
	| 'outExpo'
	| 'layout'
	| 'tab'
	| 'linear'
	| 'springLayout'
	| 'springTab'
	| 'springRubber';

export interface AnimationNodeConfig {
	enabled?: boolean;
	durationMs?: number;
	curve?: AnimationCurveName;
	style?: AnimationStyle;
	/** Start fraction for `popin` (`0.88` = 88%) or `slide`/`slidefade` (`0.15` = 15% seam reveal). */
	minRatio?: number;
	/** When true, keyboard-initiated mutations skip this leaf (`NOTES.md` / ADR-0010). */
	pointerOnly?: boolean;
}

export type AnimationTreeOverrides = Partial<Record<AnimationLeafId, AnimationNodeConfig>>;

export interface ResolvedAnimationSpec {
	leaf: AnimationLeafId;
	enabled: boolean;
	durationMs: number;
	curve: AnimationCurveName;
	style: AnimationStyle;
	minRatio: number;
	pointerOnly: boolean;
}

export const ANIMATION_TREE_PARENTS: Readonly<Record<AnimationLeafId, AnimationLeafId | null>> = {
	global: null,
	panes: 'global',
	panesIn: 'panes',
	panesMove: 'panes',
	panesOut: 'panes',
	tabs: 'global',
	tabsIn: 'tabs',
	tabsMove: 'tabs',
	tabsOut: 'tabs',
	overlays: 'global',
	overlaysIn: 'overlays',
	overlaysOut: 'overlays',
	workspaces: 'global',
	fadeSwitch: 'global'
};

export const DEFAULT_ANIMATION_TREE: Readonly<Record<AnimationLeafId, AnimationNodeConfig>> = {
	global: {
		enabled: true,
		durationMs: LAYOUT_DURATION_MS,
		curve: 'outExpo',
		style: 'slide',
		minRatio: 1,
		pointerOnly: false
	},
	panes: {
		durationMs: LAYOUT_DURATION_MS,
		curve: 'springLayout',
		style: 'slide',
		pointerOnly: true
	},
	panesIn: {
		style: 'slidefade',
		minRatio: 0.16
	},
	panesMove: {
		style: 'slide',
		minRatio: 1
	},
	panesOut: {
		durationMs: RETIRE_DURATION_MS,
		curve: 'outExpo',
		style: 'popin',
		minRatio: 0.96
	},
	tabs: {
		durationMs: TAB_DURATION_MS,
		curve: 'tab',
		style: 'slide',
		pointerOnly: true
	},
	tabsIn: {
		style: 'popin',
		minRatio: 0.88
	},
	tabsMove: {
		curve: 'springTab',
		style: 'slide',
		minRatio: 1
	},
	tabsOut: {
		durationMs: TAB_EXIT_DURATION_MS,
		style: 'popin',
		minRatio: 0.86
	},
	overlays: {
		durationMs: 200,
		curve: 'layout',
		style: 'popin',
		minRatio: 0.95,
		pointerOnly: false
	},
	overlaysIn: {
		durationMs: 200
	},
	overlaysOut: {
		durationMs: 150
	},
	workspaces: {
		durationMs: 240,
		curve: 'layout',
		style: 'slidefade',
		minRatio: 0.2,
		pointerOnly: true
	},
	fadeSwitch: {
		durationMs: 150,
		curve: 'outExpo',
		style: 'fade',
		minRatio: 1,
		pointerOnly: false
	}
};

/**
 * Resolve an animation leaf by walking `leaf -> parent -> ... -> global`, applying
 * optional user overrides, `Motion` tier (`full | reduced | none`), and input `cause`.
 */
export function resolveAnimationLeaf(
	leaf: AnimationLeafId,
	motion: Motion,
	cause: MotionCause = 'pointer',
	overrides?: AnimationTreeOverrides
): ResolvedAnimationSpec {
	const chain: AnimationLeafId[] = [];
	let cur: AnimationLeafId | null = leaf;
	while (cur !== null) {
		chain.push(cur);
		cur = ANIMATION_TREE_PARENTS[cur];
	}

	let enabled = true;
	let durationMs = LAYOUT_DURATION_MS;
	let curve: AnimationCurveName = 'outExpo';
	let style: AnimationStyle = 'slide';
	let minRatio = 1;
	let pointerOnly = false;

	for (let i = chain.length - 1; i >= 0; i--) {
		const id = chain[i];
		if (!id) continue;
		const base = DEFAULT_ANIMATION_TREE[id];
		if (base) {
			if (base.enabled !== undefined) enabled = base.enabled;
			if (base.durationMs !== undefined) durationMs = base.durationMs;
			if (base.curve !== undefined) curve = base.curve;
			if (base.style !== undefined) style = base.style;
			if (base.minRatio !== undefined) minRatio = base.minRatio;
			if (base.pointerOnly !== undefined) pointerOnly = base.pointerOnly;
		}
		const ov = overrides ? overrides[id] : undefined;
		if (ov) {
			if (ov.enabled !== undefined) enabled = ov.enabled;
			if (ov.durationMs !== undefined) durationMs = ov.durationMs;
			if (ov.curve !== undefined) curve = ov.curve;
			if (ov.style !== undefined) style = ov.style;
			if (ov.minRatio !== undefined) minRatio = ov.minRatio;
			if (ov.pointerOnly !== undefined) pointerOnly = ov.pointerOnly;
		}
	}

	if (motion === 'none' || !enabled || (pointerOnly && cause === 'keyboard')) {
		return {
			leaf,
			enabled: false,
			durationMs: 0,
			curve,
			style: 'none',
			minRatio: 1,
			pointerOnly
		};
	}

	if (motion === 'reduced') {
		// Under reduced motion, spatial movement/popin disables; pure fades/overlays shorten to quick fade.
		if (
			leaf === 'panesIn' ||
			leaf === 'panesMove' ||
			leaf === 'panesOut' ||
			leaf === 'tabsIn' ||
			leaf === 'tabsMove' ||
			leaf === 'tabsOut' ||
			leaf === 'workspaces'
		) {
			return {
				leaf,
				enabled: false,
				durationMs: 0,
				curve,
				style: 'none',
				minRatio: 1,
				pointerOnly
			};
		}
		return {
			leaf,
			enabled: true,
			durationMs: Math.min(80, durationMs),
			curve: 'outExpo',
			style: 'fade',
			minRatio: 1,
			pointerOnly
		};
	}

	return {
		leaf,
		enabled: true,
		durationMs,
		curve,
		style,
		minRatio,
		pointerOnly
	};
}

export function springParamsForCurve(curve: AnimationCurveName): SpringParams {
	if (curve === 'springTab') return SPRING_TAB;
	if (curve === 'springRubber') return SPRING_RUBBER;
	return SPRING_LAYOUT;
}

// ── `panesIn` split-seam entrance geometry (Translate + Clip, zero text scale) ──

export type PaneEntrySide = 'left' | 'right' | 'top' | 'bottom';

function rectOverlapArea(a: Rect, b: Rect): number {
	const xOverlap = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
	const yOverlap = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
	return xOverlap * yOverlap;
}

/**
 * Infer which side of a split a newly spawned pane entered from by comparing it
 * against the prior pane rects (`beforePanes`) that occupied its space.
 */
export function inferPaneEntrySide(
	newPane: Rect,
	beforePanes: ReadonlyMap<string, Rect>
): PaneEntrySide {
	let bestDonor: Rect | null = null;
	let bestArea = 0;

	beforePanes.forEach((prev) => {
		const area = rectOverlapArea(newPane, prev);
		if (area > bestArea) {
			bestArea = area;
			bestDonor = prev;
		}
	});

	if (!bestDonor) {
		// No overlap (e.g. stage expanded or root replacement): find nearest prior pane center.
		let bestDist = Infinity;
		const ncx = newPane.x + newPane.w * 0.5;
		const ncy = newPane.y + newPane.h * 0.5;
		beforePanes.forEach((prev) => {
			const dx = ncx - (prev.x + prev.w * 0.5);
			const dy = ncy - (prev.y + prev.h * 0.5);
			const d2 = dx * dx + dy * dy;
			if (d2 < bestDist) {
				bestDist = d2;
				bestDonor = prev;
			}
		});
	}

	if (!bestDonor) return 'right';
	const donor: Rect = bestDonor;
	const ncx = newPane.x + newPane.w * 0.5;
	const ncy = newPane.y + newPane.h * 0.5;
	const dcx = donor.x + donor.w * 0.5;
	const dcy = donor.y + donor.h * 0.5;
	const normDx = (ncx - dcx) / Math.max(1, donor.w);
	const normDy = (ncy - dcy) / Math.max(1, donor.h);

	if (Math.abs(normDx) >= Math.abs(normDy)) {
		return normDx >= 0 ? 'right' : 'left';
	}
	return normDy >= 0 ? 'bottom' : 'top';
}

/**
 * Compute the starting `from` rect for a newly created `panesIn` pane so
 * `computeReflowTransform` / `computeClippedReflowBox` slides and unclips it
 * cleanly from its outer slot edge without scaling text or rounded corners.
 */
export function computePaneEntryFromRect(
	to: Rect,
	side: PaneEntrySide,
	startRatio: number = 0.16
): Rect {
	const r = Math.min(0.95, Math.max(0.05, startRatio));
	if (side === 'right') {
		const w = to.w * r;
		return { x: to.x + (to.w - w), y: to.y, w, h: to.h };
	}
	if (side === 'left') {
		return { x: to.x, y: to.y, w: to.w * r, h: to.h };
	}
	if (side === 'bottom') {
		const h = to.h * r;
		return { x: to.x, y: to.y + (to.h - h), w: to.w, h };
	}
	return { x: to.x, y: to.y, w: to.w, h: to.h * r };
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

/**
 * True when pane ids or solved rectangles differ beyond `epsilon` px.
 * Used to start layout reflow after host, keyboard, or pointer mutations.
 */
export function layoutPaneRectsChanged(
	before: ReadonlyMap<string, Rect>,
	after: ReadonlyMap<string, Rect>,
	epsilon: number = 0.5
): boolean {
	if (before.size !== after.size) return true;
	for (const [id, rect] of after) {
		const prev = before.get(id);
		if (!prev) return true;
		if (
			Math.abs(prev.x - rect.x) > epsilon ||
			Math.abs(prev.y - rect.y) > epsilon ||
			Math.abs(prev.w - rect.w) > epsilon ||
			Math.abs(prev.h - rect.h) > epsilon
		) {
			return true;
		}
	}
	return false;
}
