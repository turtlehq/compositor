/**
 * Drop-in adapter exposing horizon-layout motion/geometry function names backed
 * by the compiled formula sheet. Stage.svelte can swap its imports to this module
 * without changing call sites.
 */
import type { EvalContextV1 } from '../formula-core/context.ts'
import { springParamsForCurve as paramsForCurve } from '../motion/spring.ts'
import type { SpringParams } from '../motion/spring.ts'
import {
	createHorizonGeometrySheet,
	type ContentFormulaOptions,
	type HorizonGeometrySheet,
} from './geometry.ts'
import {
	createHorizonMotionSheet,
	type HorizonMotionSheet,
	type Rect,
} from './sheet.ts'
import type { ResolveOptions } from '../motion/types.ts'
import { resolveHorizonAnimationLeaf } from './tree.ts'
import type { HorizonAnimationSpec } from './tree.ts'

export const GHOST_LERP_SPEED = 24
export const TAB_FLIP_THRESHOLD_PX = 1

export const horizonMotionSheet: HorizonMotionSheet = createHorizonMotionSheet()
export const horizonGeometrySheet: HorizonGeometrySheet = createHorizonGeometrySheet()

function curveValue(group: { compiled: Record<string, { evaluate(ctx: EvalContextV1): unknown }> }, name: string, t: number): number {
	return Number(group.compiled[name].evaluate({ record: { t } }))
}

export function easeOutExpo(t: number): number {
	return curveValue(horizonMotionSheet.curves, 'easeOutExpo', t)
}

export function easeLayout(t: number): number {
	return curveValue(horizonMotionSheet.curves, 'easeLayout', t)
}

export function easeTab(t: number): number {
	return curveValue(horizonMotionSheet.curves, 'easeTab', t)
}

export function resolveAnimationLeaf(
	leaf: string,
	motion: 'full' | 'reduced' | 'none',
	cause: 'pointer' | 'keyboard' = 'pointer',
	overrides?: ResolveOptions['overrides']
): HorizonAnimationSpec {
	return resolveHorizonAnimationLeaf(leaf, motion, cause, overrides)
}

export function computeReflowTransform(
	from: Rect,
	to: Rect,
	easedProgress: number
): { tx: number; ty: number; clipRight: number; clipBottom: number; active: boolean } {
	const out = horizonMotionSheet.reflow.sample({
		record: {
			fromX: from.x,
			fromY: from.y,
			fromW: from.w,
			fromH: from.h,
			toX: to.x,
			toY: to.y,
			toW: to.w,
			toH: to.h,
			eased: easedProgress,
		},
	})
	return {
		tx: Number(out.tx),
		ty: Number(out.ty),
		clipRight: Number(out.clipRight),
		clipBottom: Number(out.clipBottom),
		active: Boolean(out.active),
	}
}

export function computeClippedReflowBox(
	from: Rect,
	to: Rect,
	easedProgress: number
): { x: number; y: number; w: number; h: number; active: boolean } {
	const out = horizonMotionSheet.clippedBox.sample({
		record: {
			fromX: from.x,
			fromY: from.y,
			fromW: from.w,
			fromH: from.h,
			toX: to.x,
			toY: to.y,
			toW: to.w,
			toH: to.h,
			eased: easedProgress,
		},
	})
	return {
		x: Number(out.x),
		y: Number(out.y),
		w: Number(out.w),
		h: Number(out.h),
		active: Boolean(out.active),
	}
}

export function computeShakeOffset(progress: number, amplitudePx: number = 5): number {
	return Number(
		horizonMotionSheet.shake.compiled.dx.evaluate({
			record: { progress, amplitude: amplitudePx },
		})
	)
}

export function lerpRect(
	current: Rect,
	target: Rect,
	dtSec: number,
	speed: number = GHOST_LERP_SPEED,
	epsilon: number = 0.5
): { rect: Rect; settled: boolean } {
	const out = horizonMotionSheet.ghost.sample({
		record: {
			curX: current.x,
			curY: current.y,
			curW: current.w,
			curH: current.h,
			targetX: target.x,
			targetY: target.y,
			targetW: target.w,
			targetH: target.h,
			dtSec,
			speed,
			epsilon,
		},
	})
	return {
		rect: { x: Number(out.x), y: Number(out.y), w: Number(out.w), h: Number(out.h) },
		settled: Boolean(out.settled),
	}
}

export function computeTabFlipDeltas(
	prevLefts: ReadonlyMap<string, number>,
	nextLefts: ReadonlyMap<string, number>,
	thresholdPx: number = TAB_FLIP_THRESHOLD_PX
): Map<string, number> {
	const deltas = new Map<string, number>()
	const flip = horizonMotionSheet.tabFlip
	nextLefts.forEach((nextLeft, id) => {
		const prevLeft = prevLefts.get(id)
		if (prevLeft === undefined) return
		const out = flip.sample({
			record: { prevLeft, nextLeft, threshold: thresholdPx },
		})
		if (Boolean(out.include)) deltas.set(id, Number(out.delta))
	})
	return deltas
}

export function computePaneEntryFromRect(
	to: Rect,
	side: 'left' | 'right' | 'top' | 'bottom',
	startRatio: number = 0.16
): Rect {
	const r = Math.min(0.95, Math.max(0.05, startRatio))
	const out = horizonMotionSheet.panesIn.sample({
		record: {
			toX: to.x,
			toY: to.y,
			toW: to.w,
			toH: to.h,
			side,
			startRatio: r,
		},
	})
	return { x: Number(out.x), y: Number(out.y), w: Number(out.w), h: Number(out.h) }
}

export function contentRectForPane(paneRect: Rect, opts: ContentFormulaOptions = {}): Rect {
	const group = horizonGeometrySheet.content
	const out = group.sample({
		record: {
			paneX: paneRect.x,
			paneY: paneRect.y,
			paneW: paneRect.w,
			paneH: paneRect.h,
			panePadding: opts.panePadding ?? 6,
			borderWidth: opts.borderWidth ?? 1,
			tabBarHeight: opts.tabBarHeight ?? 28,
			headerGap: opts.headerGap ?? 6,
			toolbarHeight: opts.toolbarHeight ?? 0,
			contentInsetSide: opts.contentInsetSide ?? 0,
			contentInsetBottom: opts.contentInsetBottom ?? 0,
		},
	})
	return { x: Number(out.x), y: Number(out.y), w: Number(out.w), h: Number(out.h) }
}

export interface SpringRectState {
	x: number
	y: number
	w: number
	h: number
	vx: number
	vy: number
	vw: number
	vh: number
}

export interface SpringRectStepResult {
	state: SpringRectState
	rect: Rect
	settled: boolean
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
		vh: 0,
	}
}

export function springParamsForCurve(curve: string): SpringParams {
	return paramsForCurve(curve)
}

function springAxis(
	current: number,
	velocity: number,
	target: number,
	dtSec: number,
	params: SpringParams,
	posEpsilon: number,
	velEpsilon: number
): { value: number; velocity: number; settled: boolean } {
	const out = horizonMotionSheet.springStep.sample({
		record: {
			current,
			velocity,
			target,
			dtSec,
			mass: params.mass,
			stiffness: params.stiffness,
			damping: params.damping,
			posE: posEpsilon,
			velE: velEpsilon,
		},
	})
	return {
		value: Number(out.value),
		velocity: Number(out.velocity),
		settled: Boolean(out.settled),
	}
}

export function stepSpringRect(
	state: SpringRectState,
	target: Rect,
	dtSec: number,
	params: SpringParams,
	posEpsilon: number = 0.4,
	velEpsilon: number = 2
): SpringRectStepResult {
	const sx = springAxis(state.x, state.vx, target.x, dtSec, params, posEpsilon, velEpsilon)
	const sy = springAxis(state.y, state.vy, target.y, dtSec, params, posEpsilon, velEpsilon)
	const sw = springAxis(state.w, state.vw, target.w, dtSec, params, posEpsilon, velEpsilon)
	const sh = springAxis(state.h, state.vh, target.h, dtSec, params, posEpsilon, velEpsilon)
	const settled = sx.settled && sy.settled && sw.settled && sh.settled
	const nextState: SpringRectState = {
		x: sx.value,
		y: sy.value,
		w: sw.value,
		h: sh.value,
		vx: sx.velocity,
		vy: sy.velocity,
		vw: sw.velocity,
		vh: sh.velocity,
	}
	return {
		state: nextState,
		rect: { x: sx.value, y: sy.value, w: sw.value, h: sh.value },
		settled,
	}
}
