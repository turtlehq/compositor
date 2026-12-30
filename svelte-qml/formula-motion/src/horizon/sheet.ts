import type { EvalContextV1 } from '../formula-core/context.ts'
import { compileChannelGroup } from '../motion/channels.ts'
import type { CompiledChannels } from '../motion/channels.ts'
import { createExpressionCompiler } from '../motion/evaluate.ts'
import { MOTION_REGISTRY_V2 } from '../motion/registry.ts'
import type { MotionBuiltinRegistry } from '../motion/types.ts'
import { HORIZON_MOTION_FORMULAS } from './formulas.ts'

export interface Rect {
	x: number
	y: number
	w: number
	h: number
}

export interface HorizonMotionSheet {
	readonly registryVersion: string
	readonly formulaCount: number
	readonly curves: CompiledChannels
	readonly reflow: CompiledChannels
	readonly clippedBox: CompiledChannels
	readonly shake: CompiledChannels
	readonly ghost: CompiledChannels
	readonly spring: CompiledChannels
	readonly springStep: CompiledChannels
	readonly panesIn: CompiledChannels
	readonly tabFlip: CompiledChannels
}

/** Compile every Horizon motion channel with one shared parser cache. */
export function createHorizonMotionSheet(
	registry: MotionBuiltinRegistry = MOTION_REGISTRY_V2
): HorizonMotionSheet {
	const compiler = createExpressionCompiler(registry)
	const curves = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.curves)
	const reflow = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.reflow)
	const clippedBox = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.clippedBox)
	const shake = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.shake)
	const ghost = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.ghost)
	const spring = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.spring)
	const springStep = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.springStep)
	const panesIn = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.panesIn)
	const tabFlip = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.tabFlip)
	return {
		registryVersion: registry.version,
		formulaCount: compiler.size,
		curves,
		reflow,
		clippedBox,
		shake,
		ghost,
		spring,
		springStep,
		panesIn,
		tabFlip,
	}
}

export function rectRecord(prefix: 'from' | 'to', rect: Rect): Record<string, number> {
	return {
		[`${prefix}X`]: rect.x,
		[`${prefix}Y`]: rect.y,
		[`${prefix}W`]: rect.w,
		[`${prefix}H`]: rect.h,
	}
}

export function reflowRecord(from: Rect, to: Rect, eased: number): EvalContextV1 {
	return {
		record: {
			...rectRecord('from', from),
			...rectRecord('to', to),
			eased,
		},
	}
}

export function ghostRecord(
	cur: Rect,
	target: Rect,
	dtSec: number,
	speed: number,
	epsilon: number
): EvalContextV1 {
	return {
		record: {
			curX: cur.x,
			curY: cur.y,
			curW: cur.w,
			curH: cur.h,
			targetX: target.x,
			targetY: target.y,
			targetW: target.w,
			targetH: target.h,
			dtSec,
			speed,
			epsilon,
		},
	}
}

export function entryRecord(
	to: Rect,
	side: 'left' | 'right' | 'top' | 'bottom',
	startRatio: number
): EvalContextV1 {
	return {
		record: { toX: to.x, toY: to.y, toW: to.w, toH: to.h, side, startRatio },
	}
}

export function sampleCurves(
	sheet: HorizonMotionSheet,
	t: number
): { easeOutExpo: number; easeLayout: number; easeTab: number } {
	const out = sheet.curves.sampleNumbers({ record: { t } })
	return {
		easeOutExpo: out.easeOutExpo,
		easeLayout: out.easeLayout,
		easeTab: out.easeTab,
	}
}

export function sampleReflow(
	sheet: HorizonMotionSheet,
	from: Rect,
	to: Rect,
	eased: number
): { tx: number; ty: number; clipRight: number; clipBottom: number; active: boolean } {
	const out = sheet.reflow.sample(reflowRecord(from, to, eased))
	return {
		tx: Number(out.tx),
		ty: Number(out.ty),
		clipRight: Number(out.clipRight),
		clipBottom: Number(out.clipBottom),
		active: Boolean(out.active),
	}
}

export function sampleClippedBox(
	sheet: HorizonMotionSheet,
	from: Rect,
	to: Rect,
	eased: number
): Rect & { active: boolean } {
	const out = sheet.clippedBox.sample(reflowRecord(from, to, eased))
	return {
		x: Number(out.x),
		y: Number(out.y),
		w: Number(out.w),
		h: Number(out.h),
		active: Boolean(out.active),
	}
}

export function sampleShake(
	sheet: HorizonMotionSheet,
	progress: number,
	amplitudePx: number
): number {
	return Number(sheet.shake.compiled.dx.evaluateNumber({ record: { progress, amplitude: amplitudePx } }))
}

export function sampleGhost(
	sheet: HorizonMotionSheet,
	cur: Rect,
	target: Rect,
	dtSec: number,
	speed = 24,
	epsilon = 0.5
): { rect: Rect; settled: boolean } {
	const out = sheet.ghost.sample(ghostRecord(cur, target, dtSec, speed, epsilon))
	return {
		rect: { x: Number(out.x), y: Number(out.y), w: Number(out.w), h: Number(out.h) },
		settled: Boolean(out.settled),
	}
}

export function sampleSpring(
	sheet: HorizonMotionSheet,
	tSec: number,
	responseSec: number,
	dampingRatio: number
): number {
	return Number(
		sheet.spring.compiled.position.evaluateNumber({
			record: { tSec, response: responseSec, damping: dampingRatio },
		})
	)
}

export interface SpringStepSample {
	value: number
	velocity: number
	settled: boolean
}

export function sampleSpringStep(
	sheet: HorizonMotionSheet,
	current: number,
	velocity: number,
	target: number,
	dtSec: number,
	mass: number,
	stiffness: number,
	damping: number,
	posE: number,
	velE: number
): SpringStepSample {
	const out = sheet.springStep.sample({
		record: {
			current,
			velocity,
			target,
			dtSec,
			mass,
			stiffness,
			damping,
			posE,
			velE,
		},
	})
	return {
		value: Number(out.value),
		velocity: Number(out.velocity),
		settled: Boolean(out.settled),
	}
}

export function samplePanesIn(
	sheet: HorizonMotionSheet,
	to: Rect,
	side: 'left' | 'right' | 'top' | 'bottom',
	startRatio: number
): Rect {
	const out = sheet.panesIn.sampleNumbers(entryRecord(to, side, startRatio))
	return { x: out.x, y: out.y, w: out.w, h: out.h }
}

export function sampleTabFlip(
	sheet: HorizonMotionSheet,
	prevLeft: number,
	nextLeft: number,
	threshold: number = 1
): { delta: number; include: boolean } {
	const out = sheet.tabFlip.sample({ record: { prevLeft, nextLeft, threshold } })
	return { delta: Number(out.delta), include: Boolean(out.include) }
}
