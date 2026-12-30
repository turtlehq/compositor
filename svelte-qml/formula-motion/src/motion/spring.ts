/** Stateful-spring math shared by the motion-v2 step builtins and host wrappers. */

export interface SpringParams {
	mass: number
	stiffness: number
	damping: number
}

export interface SpringStepResult {
	value: number
	velocity: number
	settled: boolean
}

export function springFromResponse(
	responseSec: number,
	dampingRatio: number,
	mass: number = 1
): SpringParams {
	const safeResp = Math.max(0.02, responseSec)
	const safeMass = Math.max(0.01, mass)
	const safeZeta = Math.max(0.05, dampingRatio)
	const omega = (2 * Math.PI) / safeResp
	const stiffness = safeMass * omega * omega
	const damping = 2 * safeZeta * Math.sqrt(stiffness * safeMass)
	return { mass: safeMass, stiffness, damping }
}

/** Horizon spring presets: layout, tab, rubber. */
export const SPRING_LAYOUT: SpringParams = springFromResponse(0.26, 1.0)
export const SPRING_TAB: SpringParams = springFromResponse(0.17, 1.0)
export const SPRING_RUBBER: SpringParams = springFromResponse(0.32, 0.78)

export function springParamsForCurve(curve: string): SpringParams {
	if (curve === 'springTab') return SPRING_TAB
	if (curve === 'springRubber') return SPRING_RUBBER
	return SPRING_LAYOUT
}

/**
 * Advance a 1D spring from `(current, velocity)` toward `target` over `dtSec`.
 * Matches horizon-layout's `stepSpring1D` (including settle thresholds).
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
	const delta = target - current
	if (Math.abs(delta) < posEpsilon && Math.abs(velocity) < velEpsilon) {
		return { value: target, velocity: 0, settled: true }
	}
	const dt = Math.min(0.05, Math.max(0.001, dtSec))
	const m = Math.max(1e-4, params.mass)
	const k = Math.max(1e-4, params.stiffness)
	const c = Math.max(0, params.damping)
	const omega = Math.sqrt(k / m)
	const zeta = c / (2 * Math.sqrt(k * m))

	// Solve homogeneous ODE for y(t) = x(t) - target, y(0) = -delta, y'(0) = velocity
	const y0 = -delta
	const v0 = velocity
	let y = 0
	let dy = 0

	if (zeta < 1 - 1e-4) {
		const omegaD = omega * Math.sqrt(1 - zeta * zeta)
		const decay = Math.exp(-zeta * omega * dt)
		const cos = Math.cos(omegaD * dt)
		const sin = Math.sin(omegaD * dt)
		const a = y0
		const b = (v0 + zeta * omega * y0) / omegaD
		y = decay * (a * cos + b * sin)
		dy = decay * ((-zeta * omega * a + omegaD * b) * cos + (-zeta * omega * b - omegaD * a) * sin)
	} else if (zeta <= 1 + 1e-4) {
		const decay = Math.exp(-omega * dt)
		const a = y0
		const b = v0 + omega * y0
		y = decay * (a + b * dt)
		dy = decay * (b - omega * (a + b * dt))
	} else {
		const root = Math.sqrt(zeta * zeta - 1)
		const r1 = -omega * (zeta - root)
		const r2 = -omega * (zeta + root)
		const denom = r1 - r2
		const c1 = (v0 - r2 * y0) / denom
		const c2 = (r1 * y0 - v0) / denom
		const e1 = Math.exp(r1 * dt)
		const e2 = Math.exp(r2 * dt)
		y = c1 * e1 + c2 * e2
		dy = c1 * r1 * e1 + c2 * r2 * e2
	}

	const nextVal = target + y
	if (Math.abs(target - nextVal) < posEpsilon && Math.abs(dy) < velEpsilon) {
		return { value: target, velocity: 0, settled: true }
	}
	return { value: nextVal, velocity: dy, settled: false }
}
