import { V1_BUILTIN_NAMES } from '../formula-core/registry.ts'
import { stepSpring1D } from './spring.ts'
import type { SpringParams } from './spring.ts'
import type { MotionBuiltin, MotionBuiltinRegistry } from './types.ts'

function num(value: unknown): number {
	return Number(value)
}

/**
 * Deterministic cubic-bezier easing, matching horizon's original scroll-motion
 * solver exactly (8 Newton steps, 30 bisection steps, 1e-5 tolerance) so the
 * single curve registry reproduces existing sampled values.
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
	const bx = (s: number) => ((1 - 3 * x2 + 3 * x1) * s + (3 * x2 - 6 * x1)) * s * s + 3 * x1 * s
	const by = (s: number) => ((1 - 3 * y2 + 3 * y1) * s + (3 * y2 - 6 * y1)) * s * s + 3 * y1 * s
	const dbx = (s: number) =>
		3 * (1 - 3 * x2 + 3 * x1) * s * s + 2 * (3 * x2 - 6 * x1) * s + 3 * x1

	return (t: number): number => {
		if (t <= 0) return 0
		if (t >= 1) return 1
		let s = t
		for (let i = 0; i < 8; i++) {
			const err = bx(s) - t
			const d = dbx(s)
			if (Math.abs(err) < 1e-5) return by(s)
			if (Math.abs(d) < 1e-6) break
			s -= err / d
		}
		let lo = 0
		let hi = 1
		s = t
		for (let i = 0; i < 30; i++) {
			const x = bx(s)
			if (Math.abs(x - t) < 1e-5) break
			if (x < t) lo = s
			else hi = s
			s = (lo + hi) / 2
		}
		return by(s)
	}
}

/**
 * Closed-form unit step response `0 -> 1` for a 2nd-order spring.
 * `responseSec` is the period-like response time (ω = 2π / response); `dampingRatio`
 * is ζ (1 = critically damped). Matches horizon's `evaluateSpring` with v0 = 0.
 */
export function springStepResponse(
	tSec: number,
	responseSec: number,
	dampingRatio: number
): number {
	if (tSec <= 0) return 0
	const response = Math.max(0.02, responseSec)
	const zeta = Math.max(0.05, dampingRatio)
	const omega = (2 * Math.PI) / response
	const y0 = -1
	const v0 = 0

	if (zeta < 1 - 1e-4) {
		const omegaD = omega * Math.sqrt(1 - zeta * zeta)
		const decay = Math.exp(-zeta * omega * tSec)
		const a = y0
		const b = (v0 + zeta * omega * y0) / omegaD
		return 1 + decay * (a * Math.cos(omegaD * tSec) + b * Math.sin(omegaD * tSec))
	}

	if (zeta <= 1 + 1e-4) {
		const decay = Math.exp(-omega * tSec)
		const a = y0
		const b = v0 + omega * y0
		return 1 + decay * (a + b * tSec)
	}

	const root = Math.sqrt(zeta * zeta - 1)
	const r1 = -omega * (zeta - root)
	const r2 = -omega * (zeta + root)
	const c1 = (v0 - r2 * y0) / (r1 - r2)
	const c2 = (r1 * y0 - v0) / (r1 - r2)
	return 1 + c1 * Math.exp(r1 * tSec) + c2 * Math.exp(r2 * tSec)
}

/**
 * Host builtins for compositor motion, versioned separately from frozen formula-core v1.
 * Kept additive: names never shadow the 9 frozen v1 builtins.
 */
export const MOTION_REGISTRY_V1: MotionBuiltinRegistry = {
	version: 'motion-v1',
	builtins: {
		$lerp: {
			minArgs: 3,
			maxArgs: 3,
			call: ([from, to, t]) => num(from) + (num(to) - num(from)) * num(t),
		},
		$clamp: {
			minArgs: 3,
			maxArgs: 3,
			call: ([value, lo, hi]) => Math.min(Math.max(num(value), num(lo)), num(hi)),
		},
		$bezier: {
			minArgs: 5,
			maxArgs: 5,
			call: ([t, x1, y1, x2, y2]) =>
				cubicBezier(num(x1), num(y1), num(x2), num(y2))(num(t)),
		},
		$spring: {
			minArgs: 3,
			maxArgs: 3,
			call: ([tSec, responseSec, dampingRatio]) =>
				springStepResponse(num(tSec), num(responseSec), num(dampingRatio)),
		},
	},
}

const mathBuiltins: Record<string, MotionBuiltin> = {
	$min: {
		minArgs: 1,
		maxArgs: Infinity,
		call: (args) => Math.min(...args.map(num)),
	},
	$max: {
		minArgs: 1,
		maxArgs: Infinity,
		call: (args) => Math.max(...args.map(num)),
	},
	$abs: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.abs(num(x)) },
	$floor: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.floor(num(x)) },
	$ceil: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.ceil(num(x)) },
	$mod: {
		minArgs: 2,
		maxArgs: 2,
		call: ([a, b]) => num(a) - num(b) * Math.floor(num(a) / num(b)),
	},
	$sqrt: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.sqrt(num(x)) },
	$exp: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.exp(num(x)) },
	$pow: { minArgs: 2, maxArgs: 2, call: ([a, b]) => Math.pow(num(a), num(b)) },
	$sin: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.sin(num(x)) },
	$cos: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.cos(num(x)) },
	$lt: { minArgs: 2, maxArgs: 2, call: ([a, b]) => num(a) < num(b) },
	$lte: { minArgs: 2, maxArgs: 2, call: ([a, b]) => num(a) <= num(b) },
	$gte: { minArgs: 2, maxArgs: 2, call: ([a, b]) => num(a) >= num(b) },
	$ne: { minArgs: 2, maxArgs: 2, call: ([a, b]) => a !== b },
	$springStepValue: {
		minArgs: 9,
		maxArgs: 9,
		call: (args) => springStepFromArgs(args).value,
	},
	$springStepVelocity: {
		minArgs: 9,
		maxArgs: 9,
		call: (args) => springStepFromArgs(args).velocity,
	},
	$springStepSettled: {
		minArgs: 9,
		maxArgs: 9,
		call: (args) => springStepFromArgs(args).settled,
	},
}

function springStepFromArgs(args: unknown[]) {
	const params: SpringParams = {
		mass: num(args[4]),
		stiffness: num(args[5]),
		damping: num(args[6]),
	}
	return stepSpring1D(
		num(args[0]),
		num(args[1]),
		num(args[2]),
		num(args[3]),
		params,
		num(args[7]),
		num(args[8])
	)
}

for (const name of Object.keys(mathBuiltins)) {
	if (name in MOTION_REGISTRY_V1.builtins) {
		throw new Error(`motion-v2 builtin ${name} collides with motion-v1`)
	}
}

/** `motion-v1` plus math/comparison helpers for procedural curves, shake, and geometry. */
export const MOTION_REGISTRY_V2: MotionBuiltinRegistry = {
	version: 'motion-v2',
	builtins: {
		...MOTION_REGISTRY_V1.builtins,
		...mathBuiltins,
	},
}

/** Validate that an extension registry is additive over the frozen core's builtin names. */
export function assertAdditiveRegistry(registry: MotionBuiltinRegistry): void {
	const frozen = new Set<string>(V1_BUILTIN_NAMES)
	for (const name of Object.keys(registry.builtins)) {
		if (frozen.has(name)) {
			throw new Error(`Registry ${registry.version} shadows frozen formula-core builtin ${name}`)
		}
		if (!/^\$[A-Za-z_]\w*$/.test(name)) {
			throw new Error(`Registry ${registry.version} has invalid builtin name ${name}`)
		}
	}
}
